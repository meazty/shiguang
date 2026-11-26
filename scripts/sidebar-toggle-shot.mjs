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
  "http://localhost:3210/p/4badc096-c493-403c-9b02-e8f88b87e12a",
  { waitUntil: "networkidle0" },
);
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: "shots/sidebar-toggle-top.png" });
await page.evaluate(() => {
  document
    .querySelector('button[aria-label="隐藏侧边栏"]')
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => ({
    hidden: document.querySelector(".sidebar-shell")?.getBoundingClientRect()
      .width,
    toggle: Boolean(
      document.querySelector('button[aria-label="显示侧边栏"]'),
    ),
  })),
);
await page.screenshot({ path: "shots/sidebar-toggle-hidden.png" });
await browser.close();
console.log("done");
