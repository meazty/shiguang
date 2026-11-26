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
await new Promise((r) => setTimeout(r, 1200));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "目录")
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
const result = await page.evaluate(() => {
  const panel = [...document.querySelectorAll("div")].find((element) =>
    element.textContent?.includes("页面大纲"),
  );
  const buttons = [...(panel?.querySelectorAll("button") ?? [])].slice(1);
  return {
    items: buttons.map((button) => button.textContent?.trim()).slice(0, 8),
    panel: Boolean(panel),
  };
});
await page.screenshot({ path: "shots/page-outline.png" });
console.log(result);
await browser.close();
