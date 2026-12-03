import { NextResponse } from "next/server";
import { deleteView, getDatabase, updateView } from "@/lib/databases";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ databaseId: string; viewId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { databaseId, viewId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as {
    name?: unknown;
    config?: unknown;
  } | null;
  const patch: { name?: string; config?: Record<string, unknown> } = {};
  if (typeof body?.name === "string" && body.name.trim()) {
    patch.name = body.name.trim().slice(0, 120);
  }
  if (
    body?.config &&
    typeof body.config === "object" &&
    !Array.isArray(body.config)
  ) {
    patch.config = body.config as Record<string, unknown>;
  }
  if (patch.name === undefined && patch.config === undefined) {
    return NextResponse.json({ error: "缺少内容" }, { status: 400 });
  }
  await updateView(databaseId, viewId, patch);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, { params }: Params) {
  const { databaseId, viewId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  const deleted = await deleteView(databaseId, viewId);
  if (!deleted) {
    return NextResponse.json(
      { error: "至少保留一个视图" },
      { status: 400 },
    );
  }
  return NextResponse.json({ ok: true });
}
