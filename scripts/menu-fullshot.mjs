import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

const row = await page.$('nav a[href^="/p/"]');
const container = await row.evaluateHandle((el) => el.parentElement);
const el = container.asElement();
const box = await el.boundingBox();
await page.mouse.move(box.x + 60, box.y + box.height / 2);
await (await el.$('[aria-label="页面更多"]')).click();
await new Promise((r) => setTimeout(r, 600));

const rect = await page.evaluate(() => {
  const r = document.querySelector(".page-row-menu").getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
});
await page.screenshot({ path: "shots/menu-full.png" });
console.log(JSON.stringify(rect));
await browser.close();
