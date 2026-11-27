import { NextResponse } from "next/server";
import { asyncRestoreVersion } from "@/lib/pages-async";
import { hasPageUnlock, isPageLockedAsync } from "@/lib/page-lock";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string; versionId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { pageId, versionId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  if (await isPageLockedAsync(pageId) && !(await hasPageUnlock(pageId))) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const doc = await asyncRestoreVersion(pageId, versionId);
  if (!doc) return NextResponse.json({ error: "版本不存在" }, { status: 404 });
  return NextResponse.json({ doc });
}
