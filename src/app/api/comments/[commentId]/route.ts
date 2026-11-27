import { NextResponse } from "next/server";
import {
  asyncCommentPageId,
  asyncDeleteComment,
  asyncSetCommentResolved,
} from "@/lib/comments-async";
import { denyCommentAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ commentId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { commentId } = await params;
  const pageId = await asyncCommentPageId(commentId);
  if (!pageId) {
    return NextResponse.json({ error: "评论不存在" }, { status: 404 });
  }
  const denied = await denyCommentAsync(request, pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    resolved?: boolean;
  };
  await asyncSetCommentResolved(commentId, Boolean(body.resolved));
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, { params }: Params) {
  const { commentId } = await params;
  const pageId = await asyncCommentPageId(commentId);
  if (!pageId) {
    return NextResponse.json({ error: "评论不存在" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  await asyncDeleteComment(commentId);
  return NextResponse.json({ ok: true });
}
