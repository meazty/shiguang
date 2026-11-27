import { NextResponse } from "next/server";
import { addMember, listMembers } from "@/lib/members";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { workspaceId } = await params;
  return NextResponse.json({ members: listMembers(workspaceId) });
}

export async function POST(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    role?: "viewer" | "commenter" | "editor" | "manager";
    accountId?: string | null;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: "缺少成员名称" }, { status: 400 });
  }
  const member = addMember(workspaceId, {
    name: body.name,
    email: body.email,
    role: body.role,
    accountId: body.accountId ?? null,
  });
  logAudit({ action: "member.add", target: member.id, detail: member.name });
  return NextResponse.json({ member }, { status: 201 });
}
