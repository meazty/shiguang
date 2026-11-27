import { NextResponse } from "next/server";
import { getVersionDoc } from "@/lib/pages";
import { hasPageUnlock, isPageLocked } from "@/lib/page-lock";
import { denyPageReadAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string; versionId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId, versionId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  if (isPageLocked(pageId) && !(await hasPageUnlock(pageId))) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const version = getVersionDoc(versionId);
  if (!version || version.pageId !== pageId) {
    return NextResponse.json({ error: "版本不存在" }, { status: 404 });
  }
  return NextResponse.json({ doc: version.doc });
}
