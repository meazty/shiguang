import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { visiblePagesAsync } from "@/lib/isolation";
import { asyncCreateReminder } from "@/lib/notifications-async";
import { buildReviewAsync } from "@/lib/review";
import { todayKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    enabled?: boolean;
    time?: string;
    includeTodos?: boolean;
    includeRandom?: boolean;
  };
  if (!body.enabled) {
    return NextResponse.json({ created: false, reason: "disabled" });
  }
  const time = /^\d{2}:\d{2}$/.test(body.time ?? "") ? body.time! : "21:00";
  const [hour, minute] = time.split(":").map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  if (now.getTime() < target.getTime()) {
    return NextResponse.json({ created: false, reason: "not-yet" });
  }

  const dateKey = todayKey(now);
  const metaKey = `review_notified:${account.id}:${dateKey}`;
  const db = getAsyncDbAdapter();
  const existing = await db.get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [metaKey],
  );
  if (existing) {
    return NextResponse.json({ created: false, reason: "already-sent" });
  }

  const review = await buildReviewAsync(now, await visiblePagesAsync(account));
  const notification = await asyncCreateReminder({
    accountId: account.id,
    pageId: null,
    title: `每日回顾 · ${review.dateLabel}`,
    body: `今天编辑了 ${review.stats.todayCount} 篇，还有 ${review.stats.unfinishedCount} 个待办未完成。`,
    url: `/review?todos=${body.includeTodos === false ? "0" : "1"}&random=${body.includeRandom === false ? "0" : "1"}`,
    dueAt: now.toISOString(),
  });
  await db.run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [metaKey, notification.id],
  );
  return NextResponse.json({ created: true, notification });
}
