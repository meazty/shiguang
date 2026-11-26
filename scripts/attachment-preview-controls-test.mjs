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
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "附件")
    ?.click();
});
await new Promise((r) => setTimeout(r, 5000));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((button) => button.textContent?.trim() === "预览")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.getAttribute("aria-label") === "放大")
    ?.click();
});
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.getAttribute("aria-label") === "旋转 90 度")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
const image = await page.$('[role="dialog"] img');
const box = await image.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 30);
await page.mouse.up();
await new Promise((r) => setTimeout(r, 300));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    const img = dialog?.querySelector("img");
    return {
      text: dialog?.innerText.match(/\d+%/)?.[0],
      style: img?.getAttribute("style"),
    };
  }),
);
await page.screenshot({ path: "shots/attachment-preview-controls.png" });
await browser.close();
