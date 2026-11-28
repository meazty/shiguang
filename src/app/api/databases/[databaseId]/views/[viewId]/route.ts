import { NextResponse } from "next/server";
import { deleteView, getDatabase } from "@/lib/databases";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ databaseId: string; viewId: string }> };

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
