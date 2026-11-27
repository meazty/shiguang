import { NextResponse } from "next/server";
import { restoreVersion } from "@/lib/pages";
import { hasPageUnlock, isPageLocked } from "@/lib/page-lock";
import { denyWrite } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string; versionId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { pageId, versionId } = await params;
  const denied = denyWrite(request, pageId);
  if (denied) return denied;
  if (isPageLocked(pageId) && !(await hasPageUnlock(pageId))) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const doc = restoreVersion(pageId, versionId);
  if (!doc) return NextResponse.json({ error: "版本不存在" }, { status: 404 });
  return NextResponse.json({ doc });
}
