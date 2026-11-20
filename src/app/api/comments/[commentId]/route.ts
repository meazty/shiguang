import { NextResponse } from "next/server";
import { deleteComment, setCommentResolved } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ commentId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { commentId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    resolved?: boolean;
  };
  setCommentResolved(commentId, Boolean(body.resolved));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { commentId } = await params;
  deleteComment(commentId);
  return NextResponse.json({ ok: true });
}
