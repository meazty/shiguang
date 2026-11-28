import { NextResponse } from "next/server";
import { asyncGetDoc } from "@/lib/pages-async";
import { asyncSaveDoc } from "@/lib/pages-async-save";
import { cleanupDatabasesForPage } from "@/lib/database-transfer";
import { hasPageUnlock, isPageLockedAsync } from "@/lib/page-lock";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

async function locked(pageId: string): Promise<boolean> {
  return await isPageLockedAsync(pageId) && !(await hasPageUnlock(pageId));
}

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  if (await locked(pageId)) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  return NextResponse.json({ doc: await asyncGetDoc(pageId) });
}

export async function PUT(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  if (await locked(pageId)) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const body = (await request.json().catch(() => null)) as {
    doc?: unknown;
  } | null;
  if (!body || body.doc === undefined) {
    return NextResponse.json({ error: "缺少 doc" }, { status: 400 });
  }
  const docJson = JSON.stringify(body.doc);
  if (docJson.length > 8_000_000) {
    return NextResponse.json({ error: "文档过大" }, { status: 413 });
  }
  await asyncSaveDoc(pageId, docJson);
  await cleanupDatabasesForPage(pageId, docJson);
  return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
}
