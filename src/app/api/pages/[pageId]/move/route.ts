import { NextResponse } from "next/server";
import { getPage, movePage } from "@/lib/pages";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    parentId?: string | null;
    beforeId?: string | null;
    afterId?: string | null;
  };
  if (!getPage(pageId)) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }
  const parentId = body.parentId ?? null;
  if (parentId && !getPage(parentId)) {
    return NextResponse.json({ error: "目标页面不存在" }, { status: 404 });
  }
  if (parentId === pageId) {
    return NextResponse.json({ error: "不能移动到自身" }, { status: 400 });
  }
  const page = movePage(pageId, {
    parentId,
    beforeId: body.beforeId ?? null,
    afterId: body.afterId ?? null,
  });
  if (!page) {
    return NextResponse.json({ error: "不能移动到子页面" }, { status: 400 });
  }
  return NextResponse.json({ page });
}
