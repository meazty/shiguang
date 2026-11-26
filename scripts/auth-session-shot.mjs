import puppeteer from "puppeteer-core";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const auth = JSON.parse(
  db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
);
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

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setCookie({
  name: "sg_session",
  value: token,
  domain: "localhost",
  path: "/",
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "账户")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  dialog?.querySelector(".overflow-y-auto")?.scrollTo(0, 500);
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "shots/auth-sessions.png" });
await browser.close();
db.prepare("DELETE FROM auth_sessions WHERE id = ?").run(id);
console.log("done");
