import { NextResponse } from "next/server";
import { removeMemberAsync, updateMemberAsync } from "@/lib/members";
import { accountForRequestAsync } from "@/lib/accounts";
import { roleForWorkspaceAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ workspaceId: string; memberId: string }> };

async function denied(request: Request, workspaceId: string) {
  const account = await accountForRequestAsync(request);
  if (!account) return null;
  const role = await roleForWorkspaceAsync(account, workspaceId);
  if (role === "owner" || role === "manager") return null;
  return NextResponse.json({ error: "需要空间管理权限" }, { status: 403 });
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
  return NextResponse.json({ member });
}

export async function DELETE(request: Request, { params }: Params) {
  const { workspaceId, memberId } = await params;
  const deniedResponse = await denied(request, workspaceId);
  if (deniedResponse) return deniedResponse;
  await removeMemberAsync(workspaceId, memberId);
  return NextResponse.json({ ok: true });
}
