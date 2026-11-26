import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const auth = JSON.parse(
  db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
);
const expires = Date.now() + 3_600_000;
const signature = crypto
  .createHmac("sha256", auth.secret)
  .update(`v1:${expires}`)
  .digest("hex");
const cookie = `sg_session=${expires}.${signature}`;
const base = "http://localhost:3210";

async function api(pathname, init = {}) {
  const response = await fetch(`${base}${pathname}`, {
    ...init,
    headers: { "Content-Type": "application/json", cookie },
  });
  return { status: response.status, data: await response.json() };
}

const page = await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({ title: "重复提醒测试" }),
});
const pageId = page.data.page.id;
const created = await api("/api/notifications", {
  method: "POST",
  body: JSON.stringify({
    pageId,
    dueAt: new Date(Date.now() - 120_000).toISOString(),
    body: "每天测试",
    repeat: "daily",
  }),
});
console.log("created", created.status, created.data.notification?.repeat);
const due = await api("/api/notifications/due");
console.log(
  "due",
  due.status,
  due.data.items?.map((item) => ({ repeat: item.repeat, dueAt: item.dueAt })),
);
const list = await api("/api/notifications");
const related = list.data.items.filter((item) => item.pageId === pageId);
console.log(
  "next",
  related.map((item) => ({
    repeat: item.repeat,
    delivered: Boolean(item.deliveredAt),
    future: new Date(item.dueAt).getTime() > Date.now(),
  })),
);
await api(`/api/pages/${pageId}`, { method: "DELETE" });
console.log("cleaned");
