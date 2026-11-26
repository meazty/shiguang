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
const expires = Date.now() + 3_600_000;
const signature = crypto
  .createHmac("sha256", auth.secret)
  .update(`v1:${expires}`)
  .digest("hex");
const cookie = `sg_session=${expires}.${signature}`;

const create = await fetch("http://localhost:3210/api/pages", {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({ title: "私密日记", icon: "📔" }),
});
const { page } = await create.json();
await fetch(`http://localhost:3210/api/pages/${page.id}/lock`, {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({
    action: "lock",
    password: "test1234",
    hint: "生日后四位",
  }),
});

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const tab = await browser.newPage();
await tab.setCookie({
  name: "sg_session",
  value: `${expires}.${signature}`,
  domain: "localhost",
  path: "/",
});
await tab.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await tab.goto(`http://localhost:3210/p/${page.id}`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 600));
await tab.screenshot({ path: "shots/page-lock.png" });
await browser.close();

await fetch(`http://localhost:3210/api/pages/${page.id}`, {
  method: "DELETE",
  headers: { cookie },
});
console.log("done", page.id);
