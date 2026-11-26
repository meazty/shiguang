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
await page.goto(
  "http://localhost:3210/p/4badc096-c493-403c-9b02-e8f88b87e12a",
  { waitUntil: "networkidle0" },
);
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "标签")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.includes("AI 建议标签"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 4500));
await page.screenshot({ path: "shots/ai-tags.png" });
console.log(
  await page.evaluate(() =>
    [...document.querySelectorAll(".lm-popover button")]
      .map((button) => button.textContent?.trim())
      .filter(Boolean),
  ),
);
await browser.close();
