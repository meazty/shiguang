import { NextResponse } from "next/server";
import { setReviewTodoCheckedAsync } from "@/lib/review";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
    blockId?: string;
    checked?: boolean;
  };
  if (!body.pageId || !body.blockId || typeof body.checked !== "boolean") {
    return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  }
  const denied = await denyWriteAsync(request, body.pageId);
  if (denied) return denied;
  if (
    !(await setReviewTodoCheckedAsync(
      body.pageId,
      body.blockId,
      body.checked,
    ))
  ) {
    return NextResponse.json({ error: "待办不存在" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
