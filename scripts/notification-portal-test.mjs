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
await new Promise((r) => setTimeout(r, 600));
await page.click('button[aria-label="通知"]');
await new Promise((r) => setTimeout(r, 400));
console.log(
  await page.evaluate(() => {
    const popover = [...document.querySelectorAll(".surface")].find((element) =>
      element.textContent?.includes("通知"),
    );
    const rect = popover?.getBoundingClientRect();
    return {
      left: rect?.left,
      width: rect?.width,
      right: rect?.right,
      parent: popover?.parentElement?.tagName,
      sidebar: document.querySelector(".sidebar-shell")?.getBoundingClientRect()
        .width,
    };
  }),
);
await page.screenshot({ path: "shots/notification-portal.png" });
await browser.close();
