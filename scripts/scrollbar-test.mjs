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
await new Promise((r) => setTimeout(r, 900));
console.log(
  await page.evaluate(() => {
    const content = document.querySelector(".app-content");
    return {
      width: content?.clientWidth,
      scrollHeight: content?.scrollHeight,
      scrollbarWidth: getComputedStyle(content).scrollbarWidth,
      scrollbarColor: getComputedStyle(content).scrollbarColor,
    };
  }),
);
await page.mouse.move(900, 500);
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/home-scrollbar.png" });
await browser.close();
