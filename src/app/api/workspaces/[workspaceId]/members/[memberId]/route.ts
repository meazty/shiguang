import { NextResponse } from "next/server";
import { removeMember, updateMember } from "@/lib/members";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ workspaceId: string; memberId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { workspaceId, memberId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    role?: "viewer" | "commenter" | "editor" | "manager";
  };
  const member = updateMember(workspaceId, memberId, body);
  if (!member) return NextResponse.json({ error: "成员不存在" }, { status: 404 });
  return NextResponse.json({ member });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { workspaceId, memberId } = await params;
  removeMember(workspaceId, memberId);
  return NextResponse.json({ ok: true });
}
