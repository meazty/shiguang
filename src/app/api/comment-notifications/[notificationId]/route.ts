import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncMarkCommentNotification } from "@/lib/comment-notifications";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ notificationId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const { notificationId } = await params;
  const body = (await request.json().catch(() => ({}))) as { read?: unknown };
  const updated = await asyncMarkCommentNotification(
    notificationId,
    account.id,
    body.read !== false,
  );
  if (!updated) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
