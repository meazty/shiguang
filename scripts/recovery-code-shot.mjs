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
const base = "http://localhost:3210";
const created = await fetch(`${base}/api/pages`, {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({ title: "恢复码示例" }),
});
const { page } = await created.json();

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
await tab.goto(`${base}/p/${page.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
await tab.evaluate(() => document.querySelector('button[title="更多"]')?.click());
await new Promise((r) => setTimeout(r, 200));
await tab.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "锁定页面")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
await tab.type('input[placeholder="设置密码（至少 4 位）"]', "test1234");
await tab.type('input[placeholder="再次输入密码"]', "test1234");
await tab.type('input[placeholder="密码提示（可选）"]', "测试用");
await tab.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "锁定页面")
    ?.click();
});
await new Promise((r) => setTimeout(r, 800));
const code = await tab.evaluate(() =>
  document.querySelector('[role="dialog"] code')?.textContent?.trim(),
);
await tab.screenshot({ path: "shots/recovery-code.png" });
await browser.close();
await fetch(`${base}/api/pages/${page.id}/lock`, {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({ action: "recover", code }),
});
await fetch(`${base}/api/pages/${page.id}`, {
  method: "DELETE",
  headers: { cookie },
});
console.log("done", code);
