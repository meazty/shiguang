import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getWorkspace, listWorkspaces, updateWorkspace } from "@/lib/workspaces";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ workspaceId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    icon?: string | null;
    description?: string;
  };
  const workspace = updateWorkspace(workspaceId, body);
  if (!workspace) {
    return NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
  }
  return NextResponse.json({ workspace });
}
export async function DELETE(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const workspace = getWorkspace(workspaceId);
  if (!workspace) {
    return NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
  }
  if (listWorkspaces().length <= 1) {
    return NextResponse.json(
      { error: "至少保留一个工作空间" },
      { status: 400 },
    );
  }
  const url = new URL(request.url);
  if (url.searchParams.get("confirm") !== "delete") {
    return NextResponse.json(
      { error: "删除工作空间需要确认" },
      { status: 400 },
    );
  }
  const activeId = url.searchParams.get("activeId");
  if (activeId === workspaceId) {
    return NextResponse.json(
      { error: "不能删除当前工作空间，请先切换到其他空间" },
      { status: 400 },
    );
  }
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM pages WHERE workspace_id = ?").run(workspaceId);
    db.prepare("DELETE FROM workspaces WHERE id = ?").run(workspaceId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    return NextResponse.json(
      { error: (error as Error).message || "删除失败" },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true });
}