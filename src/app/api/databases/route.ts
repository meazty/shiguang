import { NextResponse } from "next/server";
import { createDatabase } from "@/lib/databases";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
    title?: string;
  };
  if (!body.pageId) {
    return NextResponse.json({ error: "缺少页面" }, { status: 400 });
  }
  const denied = await denyWriteAsync(request, body.pageId);
  if (denied) return denied;
  const database = await createDatabase(body.pageId, body.title?.trim() || "数据表格");
  return NextResponse.json({ database }, { status: 201 });
}
