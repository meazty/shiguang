import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  asyncListCommentNotifications,
  asyncMarkAllCommentNotificationsRead,
  asyncUnreadCommentNotifications,
} from "@/lib/comment-notifications";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return NextResponse.json({
    items: await asyncListCommentNotifications(account.id, 50),
    unread: await asyncUnreadCommentNotifications(account.id),
  });
}

export async function PATCH(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
  };
  if (body.action !== "read-all") {
    return NextResponse.json({ error: "不支持的操作" }, { status: 400 });
  }
  await asyncMarkAllCommentNotificationsRead(account.id);
  return NextResponse.json({ ok: true, unread: 0 });
}
