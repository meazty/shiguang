import { NextResponse } from "next/server";
import { addMemberAsync, listMembersAsync } from "@/lib/members";
import { logAudit } from "@/lib/audit";
import { accountForRequestAsync } from "@/lib/accounts";
import { roleForWorkspaceAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ workspaceId: string }> };

async function denied(request: Request, workspaceId: string) {
  const account = await accountForRequestAsync(request);
  if (!account) return null;
  const role = await roleForWorkspaceAsync(account, workspaceId);
  if (role === "owner" || role === "manager") return null;
  return NextResponse.json({ error: "需要空间管理权限" }, { status: 403 });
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
    name?: string;
    email?: string;
    role?: "viewer" | "commenter" | "editor" | "manager";
    accountId?: string | null;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: "缺少成员名称" }, { status: 400 });
  }
  const member = await addMemberAsync(workspaceId, {
    name: body.name,
    email: body.email,
    role: body.role,
    accountId: body.accountId ?? null,
  });
  logAudit({ action: "member.add", target: member.id, detail: member.name });
  return NextResponse.json({ member }, { status: 201 });
}
