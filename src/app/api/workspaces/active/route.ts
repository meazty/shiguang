import { NextResponse } from "next/server";
import { getActiveWorkspaceId, setActiveWorkspace } from "@/lib/workspaces";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ workspaceId: getActiveWorkspaceId() });
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    workspaceId?: string;
  };
  if (!body.workspaceId) {
    return NextResponse.json({ error: "缺少 workspaceId" }, { status: 400 });
  }
  const workspace = setActiveWorkspace(body.workspaceId);
  if (!workspace) {
    return NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, workspaceId: workspace.id });
}
