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
await page.goto(base, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.setOfflineMode(true);
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "新建页面")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent?.includes("空白页面"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 1500));
const titleInput = await page.$('input[placeholder="未命名"]');
await titleInput.click({ clickCount: 3 });
await titleInput.type("P5 离线草稿");
const editor = await page.$(".bn-editor");
await editor.click();
await page.keyboard.type("离线编辑的第一段内容");
const tagInput = await page.$('input[placeholder="添加标签"]');
await tagInput.click();
await page.keyboard.type("离线标签");
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: "shots/local-page-editor.png" });
await page.evaluate(() => {
  document.querySelector('button[aria-label="关闭本地页面"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
const stored = await page.evaluate(() =>
  JSON.parse(localStorage.getItem("lumen:local-pages") || "[]"),
);
console.log("stored", stored.map((item) => ({ id: item.id, title: item.title })));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.includes("P5 离线草稿"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
const reopened = await page.evaluate(() => ({
  title: document.querySelector('input[placeholder="未命名"]')?.value,
  text: document.body.innerText.includes("离线编辑的第一段内容"),
  tag: document.body.innerText.includes("离线标签"),
}));
console.log("reopened", reopened);
await page.evaluate(() => {
  document.querySelector('button[aria-label="关闭本地页面"]')?.click();
});
await page.setOfflineMode(false);
await new Promise((r) => setTimeout(r, 2000));
const pages = await fetch(`${base}/api/pages`, { headers: { cookie } });
const data = await pages.json();
const created = data.pages.find((item) => item.title === "P5 离线草稿");
console.log("synced", Boolean(created), "tags", created?.tags);
if (created) {
  await fetch(`${base}/api/pages/${created.id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
await browser.close();
console.log("cleaned");
