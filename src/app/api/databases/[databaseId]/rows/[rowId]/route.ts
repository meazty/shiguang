import { NextResponse } from "next/server";
import { deleteRow, getDatabase, updateRow } from "@/lib/databases";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ databaseId: string; rowId: string }>;
};

export async function PATCH(request: Request, { params }: Params) {
  const { databaseId, rowId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    values?: Record<string, unknown>;
  };
  try {
    await updateRow(databaseId, rowId, body.values ?? {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "数据格式不正确" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const { databaseId, rowId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  await deleteRow(databaseId, rowId);
  return NextResponse.json({ ok: true });
}
