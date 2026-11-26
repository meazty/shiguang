import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const auth = JSON.parse(
  db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
);
const base = "http://localhost:3210";
const testIp = "203.0.113.9";

const statuses = [];
for (let index = 0; index < 6; index += 1) {
  const response = await fetch(`${base}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": testIp },
    body: JSON.stringify({ key: "definitely-wrong" }),
  });
  statuses.push(response.status);
}
console.log("rateLimit", statuses);
db.prepare("DELETE FROM auth_attempts WHERE ip = ?").run(testIp);

const now = new Date().toISOString();
const expires = Date.now() + 3_600_000;
const id = crypto.randomUUID();
db.prepare(
  "INSERT INTO auth_sessions (id, created_at, last_seen_at, expires_at, user_agent, ip) VALUES (?, ?, ?, ?, ?, ?)",
).run(
  id,
  now,
  now,
  new Date(expires).toISOString(),
  "Mozilla/5.0 Chrome/120 Safari/537.36",
  "127.0.0.1",
);
const signature = crypto
  .createHmac("sha256", auth.secret)
  .update(`v2:${id}:${expires}`)
  .digest("hex");
const token = `${id}.${expires}.${signature}`;
const cookie = `sg_session=${token}`;

const sessions = await fetch(`${base}/api/auth/sessions`, {
  headers: { cookie },
});
const sessionsData = await sessions.json();
console.log(
  "sessions",
  sessions.status,
  sessionsData.sessions?.map((session) => ({
    current: session.current,
    ua: session.userAgent.slice(0, 20),
  })),
);

const revoke = await fetch(`${base}/api/auth/sessions`, {
  method: "DELETE",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({ id }),
});
console.log("revoke", revoke.status);
const denied = await fetch(`${base}/`, {
  headers: { cookie },
  redirect: "manual",
});
console.log("afterRevoke", denied.status, denied.headers.get("location"));

db.prepare("DELETE FROM auth_sessions WHERE id = ?").run(id);
console.log("cleaned");
