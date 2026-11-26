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
await page.goto("http://localhost:3210/tags/%E6%8E%A5%E5%8F%A3?q=%E6%A0%87%E8%AF%86", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 600));
console.log(
  await page.evaluate(() => ({
    title: document.title,
    text: document.body.innerText.match(/标签[\s\S]{0,220}/)?.[0],
    links: [...document.querySelectorAll('a[href^="/p/"]')].length,
  })),
);
await page.screenshot({ path: "shots/tag-detail.png" });
await browser.close();
