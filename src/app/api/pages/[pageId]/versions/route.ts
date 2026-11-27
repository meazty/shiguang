import { NextResponse } from "next/server";
import { asyncCreateVersion, asyncGetDoc, asyncListVersions } from "@/lib/pages-async";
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
  return NextResponse.json({ versions: await asyncListVersions(pageId) });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  if (await locked(pageId)) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const doc = await asyncGetDoc(pageId);
  if (!doc) return NextResponse.json({ error: "文档为空" }, { status: 400 });
  const version = await asyncCreateVersion(pageId, doc);
  return NextResponse.json({ version }, { status: 201 });
}
