import { NextResponse } from "next/server";
import { accountForRequest } from "@/lib/accounts";
import { roleForPage } from "@/lib/permissions";
import { asyncGetPage } from "@/lib/pages-async";
import {
  asyncCreateReminder,
  asyncListNotifications,
} from "@/lib/notifications-async";
import type { RepeatRule } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = accountForRequest(request);
  const visible = (await asyncListNotifications(100, account?.id)).filter(
    (item) =>
      account && account.role === "owner"
        ? true
        : item.pageId
          ? Boolean(account && roleForPage(account, item.pageId))
          : Boolean(account),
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
    const notification = await asyncCreateReminder({
      accountId: account?.id,
      pageId: null,
      title: "拾光 · 测试通知",
      body: "看到这条，说明提醒和桌面通知已经接通。",
      dueAt: new Date().toISOString(),
    });
    return NextResponse.json({ notification }, { status: 201 });
  }
  if (!body.pageId || !body.dueAt) {
    return NextResponse.json(
      { error: "缺少页面或提醒时间" },
      { status: 400 },
    );
  }
  if (account && account.role !== "owner" && !roleForPage(account, body.pageId)) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }
  const repeat: RepeatRule =
    body.repeat === "daily" ||
    body.repeat === "weekly" ||
    body.repeat === "monthly"
      ? body.repeat
      : "none";
  const page = await asyncGetPage(body.pageId);
  if (!page) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }
  const notification = await asyncCreateReminder({
    accountId: account?.id,
    pageId: page.id,
    title: page.title.trim() || "未命名",
    body: body.body ?? "",
    repeat,
    dueAt: body.dueAt,
  });
  return NextResponse.json({ notification }, { status: 201 });
}
