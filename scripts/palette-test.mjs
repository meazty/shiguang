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
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "偏好")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
const accents = await page.evaluate(() =>
  [...document.querySelectorAll('[aria-label^="强调色"]')].map((item) =>
    item.getAttribute("aria-label"),
  ),
);
await page.evaluate(() => {
  document
    .querySelector('[aria-label="强调色 coral"]')
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  const row = [...(dialog?.querySelectorAll("div") ?? [])].find(
    (element) => element.textContent?.trim().startsWith("纸面整体背景"),
  );
  row?.querySelector("button")?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "奶油")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log({
  accents,
  styles: await page.evaluate(() => ({
    accent: getComputedStyle(document.documentElement).getPropertyValue("--lm-accent"),
    bg: getComputedStyle(document.documentElement).getPropertyValue("--lm-bg"),
    paper: document.documentElement.dataset.paper,
  })),
});
await page.screenshot({ path: "shots/palette-options.png" });
await browser.close();
