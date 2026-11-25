import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 4 });
await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
const el = await page.$(".sidebar-edge-tab-collapse");
const box = await el.boundingBox();
await page.screenshot({
  path: "shots/sidebar-tab-detail.png",
  clip: { x: box.x - 40, y: box.y - 30, width: 120, height: 100 },
});
await browser.close();
