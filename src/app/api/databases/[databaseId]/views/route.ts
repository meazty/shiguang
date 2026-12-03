import { NextResponse } from "next/server";
import { createView, getDatabase } from "@/lib/databases";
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
    name?: string;
    type?: string;
  };
  const type =
    body.type === "board" ||
    body.type === "calendar" ||
    body.type === "gallery" ||
    body.type === "list"
      ? body.type
      : "table";
  const defaultNames: Record<typeof type, string> = {
    table: "表格",
    board: "看板",
    calendar: "日历",
    gallery: "画廊",
    list: "列表",
  };
  const view = await createView(databaseId, {
    name: body.name?.trim() || defaultNames[type],
    type,
  });
  return NextResponse.json({ view }, { status: 201 });
}
