import { NextResponse } from "next/server";
import { listComments } from "@/lib/pages";
import { asyncAddComment } from "@/lib/comments-async";
import { hasPageUnlock, isPageLockedAsync } from "@/lib/page-lock";
import { denyCommentAsync, denyPageReadAsync } from "@/lib/permissions";
import { asyncListComments } from "@/lib/comments-async";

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
  return NextResponse.json({ comments: await asyncListComments(pageId) });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyCommentAsync(request, pageId);
  if (denied) return denied;
  if (await locked(pageId)) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    body?: string;
    blockId?: string | null;
    anchorText?: string | null;
  };
  const text = (body.body ?? "").trim();
  if (!text) return NextResponse.json({ error: "内容为空" }, { status: 400 });
  const comment = await asyncAddComment({
    pageId,
    body: text.slice(0, 4000),
    blockId: body.blockId ?? null,
    anchorText: body.anchorText ?? null,
  });
  return NextResponse.json({ comment }, { status: 201 });
}
