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
console.log(
  await page.evaluate(() => ({
    accents: document.querySelectorAll('[aria-label^="强调色"]').length,
    accent: getComputedStyle(document.documentElement).getPropertyValue("--lm-accent"),
    dataset: document.documentElement.dataset.accent,
    stored: localStorage.getItem("lumen-settings"),
    signatureTitle: document
      .querySelector('[aria-label="强调色 松烟"]')
      ?.getAttribute("title"),
    signatureBackground: (() => {
      const node = document.querySelector('[aria-label="强调色 松烟"]');
      return node ? getComputedStyle(node).backgroundImage : null;
    })(),
  })),
);
await page.screenshot({ path: "shots/signature-accent.png" });
await browser.close();
