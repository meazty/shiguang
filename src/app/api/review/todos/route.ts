import { NextResponse } from "next/server";
import { denyWriteAsync } from "@/lib/permissions";
import { completeReviewTodoAsync } from "@/lib/review";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
    blockId?: string;
  };
  if (!body.pageId || !body.blockId) {
    return NextResponse.json(
      { error: "缺少页面或待办标识" },
      { status: 400 },
    );
  }
  const denied = await denyWriteAsync(request, body.pageId);
  if (denied) return denied;
  if (!(await completeReviewTodoAsync(body.pageId, body.blockId))) {
    return NextResponse.json({ error: "待办不存在" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
