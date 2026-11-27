import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createReminder } from "@/lib/notifications";
import { buildReviewAsync } from "@/lib/review";
import { todayKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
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
  const metaKey = `review_notified:${dateKey}`;
  const db = getDb();
  const existing = db
    .prepare("SELECT value FROM meta WHERE key = ?")
    .get(metaKey) as { value?: string } | undefined;
  if (existing) {
    return NextResponse.json({ created: false, reason: "already-sent" });
  }

  const review = await buildReviewAsync(now);
  const notification = createReminder({
    pageId: null,
    title: `每日回顾 · ${review.dateLabel}`,
    body: `今天编辑了 ${review.stats.todayCount} 篇，还有 ${review.stats.unfinishedCount} 个待办未完成。`,
    url: `/review?todos=${body.includeTodos === false ? "0" : "1"}&random=${body.includeRandom === false ? "0" : "1"}`,
    dueAt: now.toISOString(),
  });
  db.prepare(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(metaKey, notification.id);
  return NextResponse.json({ created: true, notification });
}
