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
await page.goto(
  "http://localhost:3210/p/66f40301-17f7-437f-8ec9-dfa032a4596a",
  { waitUntil: "networkidle0" },
);
await new Promise((r) => setTimeout(r, 900));
const outline = await page.evaluate(() => {
  const button = [...document.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === "目录",
  );
  return button
    ? {
        radius: getComputedStyle(button).borderRadius,
        height: button.getBoundingClientRect().height,
      }
    : null;
});
console.log("default", outline);
await page.screenshot({ path: "shots/outline-radius-medium.png" });
await page.evaluate(() => {
  document.documentElement.dataset.radiusControl = "large";
});
await new Promise((r) => setTimeout(r, 300));
const large = await page.evaluate(() => {
  const button = [...document.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === "目录",
  );
  return button ? getComputedStyle(button).borderRadius : null;
});
console.log("large", large);
await page.screenshot({ path: "shots/outline-radius-large.png" });
await browser.close();
