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
await page.evaluate(() => {
  localStorage.setItem(
    "lumen-settings",
    JSON.stringify({
      backgroundType: "gradient",
      backgroundFrom: "#dbeafe",
      backgroundTo: "#fbcfe8",
      backgroundAngle: 135,
      backgroundOpacity: 32,
      backgroundBlur: 0,
    }),
  );
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
    return {
      width: dialog?.getBoundingClientRect().width,
      text: dialog?.innerText.slice(0, 120),
      parent: dialog?.parentElement?.className,
    };
  }),
);
await page.screenshot({ path: "shots/settings-with-background.png" });
await page.setViewport({ width: 900, height: 800, deviceScaleFactor: 2 });
await new Promise((r) => setTimeout(r, 500));
console.log(
  "narrow",
  await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"][aria-label="设置"]');
    return {
      width: dialog?.getBoundingClientRect().width,
      text: dialog?.innerText.slice(0, 80),
    };
  }),
);
await page.screenshot({ path: "shots/settings-with-background-narrow.png" });
await browser.close();
