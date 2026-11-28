import { NextResponse } from "next/server";
import { createRow, getDatabase } from "@/lib/databases";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ databaseId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { databaseId } = await params;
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
    const row = await createRow(databaseId, body.values ?? {});
    return NextResponse.json({ row }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "数据格式不正确" },
      { status: 400 },
    );
  }
}
