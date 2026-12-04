import { NextResponse } from "next/server";
import {
  listMembersAsync,
  MEMBER_ROLE_LABELS,
  removeMemberAsync,
  updateMemberAsync,
} from "@/lib/members";
import { logAudit } from "@/lib/audit";
import { accountForRequestAsync } from "@/lib/accounts";
import { roleForWorkspaceAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ workspaceId: string; memberId: string }> };

async function denied(request: Request, workspaceId: string) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const role = await roleForWorkspaceAsync(account, workspaceId);
  if (role === "owner" || role === "manager") return null;
  return role
    ? NextResponse.json({ error: "需要空间管理权限" }, { status: 403 })
    : NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
}

export async function PATCH(request: Request, { params }: Params) {
  const { workspaceId, memberId } = await params;
  const deniedResponse = await denied(request, workspaceId);
  if (deniedResponse) return deniedResponse;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    role?: "viewer" | "commenter" | "editor" | "manager";
  };
  const member = await updateMemberAsync(workspaceId, memberId, body);
  if (!member) {
    return NextResponse.json({ error: "成员不存在" }, { status: 404 });
  }
  const actor = await accountForRequestAsync(request);
  await logAudit({
    action: "member.update",
    target: member.id,
    detail: `${member.name}（${MEMBER_ROLE_LABELS[member.role]}）`,
    actor: actor?.username,
  });
  return NextResponse.json({ member });
}

export async function DELETE(request: Request, { params }: Params) {
  const { workspaceId, memberId } = await params;
  const deniedResponse = await denied(request, workspaceId);
  if (deniedResponse) return deniedResponse;
  const existing = (await listMembersAsync(workspaceId)).find(
    (member) => member.id === memberId,
  );
  await removeMemberAsync(workspaceId, memberId);
  const actor = await accountForRequestAsync(request);
  await logAudit({
    action: "member.remove",
    target: memberId,
    detail: existing?.name ?? memberId,
    actor: actor?.username,
  });
  return NextResponse.json({ ok: true });
}
