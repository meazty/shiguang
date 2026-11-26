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
await page.goto("http://localhost:3210/tags", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
const order = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("div.border-b")]
      .filter((row) => row.querySelector('input[type="checkbox"]'))
      .map((row) => row.textContent.match(/#[^\s]+/)?.[0]),
  );
console.log("default", await order());
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "名称")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log("name", await order());
await page.screenshot({ path: "shots/tags-sort.png" });
await browser.close();
