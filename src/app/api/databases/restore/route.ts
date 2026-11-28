import { NextResponse } from "next/server";
import {
  restoreDatabase,
  type DatabaseExportPayload,
} from "@/lib/database-transfer";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
    payload?: DatabaseExportPayload;
  };
  if (!body.pageId || !body.payload) {
    return NextResponse.json({ error: "缺少页面或数据" }, { status: 400 });
  }
  const denied = await denyWriteAsync(request, body.pageId);
  if (denied) return denied;
  const databaseId = await restoreDatabase(body.payload, body.pageId);
  if (!databaseId) {
    return NextResponse.json({ error: "数据格式不正确" }, { status: 400 });
  }
  return NextResponse.json({ databaseId }, { status: 201 });
}
