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
const created = [];
for (const content of [
  "周五前整理接口文档",
  "记得预约牙医",
  "读完《设计中的设计》第三章",
]) {
  const response = await fetch(`${base}/api/inbox`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ content }),
  });
  created.push((await response.json()).item.id);
}

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setCookie({
  name: "sg_session",
  value: `${expires}.${signature}`,
  domain: "localhost",
  path: "/",
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/inbox`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.includes("AI 整理"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 5000));
await page.screenshot({ path: "shots/ai-inbox.png" });
console.log(
  await page.evaluate(
    () => document.querySelector('[role="dialog"]')?.innerText.slice(0, 200),
  ),
);
await browser.close();
for (const id of created) {
  await fetch(`${base}/api/inbox/${id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
console.log("cleaned");
