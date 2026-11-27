import { NextResponse } from "next/server";
import {
  createPageReminder,
  createReminder,
  listNotifications,
  setNotificationAccount,
  unreadNotificationCount,
  type RepeatRule,
} from "@/lib/notifications";
import { accountForRequest } from "@/lib/accounts";
import { roleForPage } from "@/lib/permissions";
import { asyncListNotifications } from "@/lib/notifications-async";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = accountForRequest(request);
  const visible = (await asyncListNotifications(100, account?.id)).filter((item) =>
    account && account.role === "owner"
      ? true
      : item.pageId
        ? Boolean(account && roleForPage(account, item.pageId))
        : false,
  );
  return NextResponse.json({
    items: visible,
    unread: visible.filter((item) => !item.readAt).length,
    now: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
  const account = accountForRequest(request);
  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
    dueAt?: string;
    body?: string;
    test?: boolean;
    repeat?: RepeatRule;
  };
  if (body.test) {
    const notification = createReminder({
      pageId: null,
      title: "拾光 · 测试通知",
      body: "看到这条，说明提醒和桌面通知已经接通。",
      dueAt: new Date().toISOString(),
    });
    if (account) setNotificationAccount(notification.id, account.id);
    return NextResponse.json({ notification }, { status: 201 });
  }
  if (!body.pageId || !body.dueAt) {
    return NextResponse.json(
      { error: "缺少页面或提醒时间" },
      { status: 400 },
    );
  }
  const repeat: RepeatRule =
    body.repeat === "daily" ||
    body.repeat === "weekly" ||
    body.repeat === "monthly"
      ? body.repeat
      : "none";
  const notification = createPageReminder(
    body.pageId,
    body.dueAt,
    body.body ?? "",
    repeat,
  );
  if (!notification) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }
  if (account) setNotificationAccount(notification.id, account.id);
  return NextResponse.json({ notification }, { status: 201 });
}
