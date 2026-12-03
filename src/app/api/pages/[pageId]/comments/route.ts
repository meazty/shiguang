import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncNotifyCommentAsync } from "@/lib/comment-notifications";
import { asyncAddComment, asyncListComments } from "@/lib/comments-async";
import { hasPageUnlock, isPageLockedAsync } from "@/lib/page-lock";
import { denyCommentAsync, denyPageReadAsync } from "@/lib/permissions";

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
  const account = await accountForRequestAsync(request);
  const comment = await asyncAddComment({
    pageId,
    body: text.slice(0, 4000),
    blockId: body.blockId ?? null,
    anchorText: body.anchorText ?? null,
    author: account,
  });
  await asyncNotifyCommentAsync({
    pageId,
    commentId: comment.id,
    body: comment.body,
    author: account,
  }).catch(() => undefined);
  return NextResponse.json({ comment }, { status: 201 });
}
