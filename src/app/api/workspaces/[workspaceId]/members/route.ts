import { NextResponse } from "next/server";
import { addMemberAsync, listMembersAsync, MEMBER_ROLE_LABELS } from "@/lib/members";
import { logAudit } from "@/lib/audit";
import { accountForRequestAsync } from "@/lib/accounts";
import { roleForWorkspaceAsync } from "@/lib/permissions";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ workspaceId: string }> };

async function denied(request: Request, workspaceId: string) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const role = await roleForWorkspaceAsync(account, workspaceId);
  if (role === "owner" || role === "manager") return null;
  return role
    ? NextResponse.json({ error: "需要空间管理权限" }, { status: 403 })
    : NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
}

export async function GET(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const deniedResponse = await denied(request, workspaceId);
  if (deniedResponse) return deniedResponse;
  return NextResponse.json({ members: await listMembersAsync(workspaceId) });
}

export async function POST(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const deniedResponse = await denied(request, workspaceId);
  if (deniedResponse) return deniedResponse;
  const body = (await request.json().catch(() => ({}))) as {
    username?: string;
    role?: "viewer" | "commenter" | "editor" | "manager";
  };
  const username = body.username?.trim();
  if (!username) {
    return NextResponse.json({ error: "请输入账号用户名" }, { status: 400 });
  }
  const account = await getAsyncDbAdapter().get<{
    id: string;
    username: string;
    display_name?: string | null;
    disabled_at?: string | null;
  }>(
    "SELECT id, username, display_name, disabled_at FROM accounts WHERE lower(username) = lower(?)",
    [username],
  );
  if (!account || account.disabled_at) {
    return NextResponse.json({ error: "账号不存在或已禁用" }, { status: 404 });
  }
  const existing = await listMembersAsync(workspaceId);
  if (existing.some((item) => item.accountId === account.id)) {
    return NextResponse.json({ error: "该账号已在空间中" }, { status: 409 });
  }
  const member = await addMemberAsync(workspaceId, {
    name: account.display_name?.trim() || account.username,
    email: "",
    role: body.role,
    accountId: account.id,
  });
  const actor = await accountForRequestAsync(request);
  await logAudit({
    action: "member.add",
    target: member.id,
    detail: `${member.name}（${MEMBER_ROLE_LABELS[member.role]}）`,
    actor: actor?.username,
  });
  return NextResponse.json({ member }, { status: 201 });
}
