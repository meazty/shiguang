import puppeteer from "puppeteer-core";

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
await new Promise((r) => setTimeout(r, 500));

const clip = await page.evaluate(() => {
  const rect = document.querySelector(".page-row-menu").getBoundingClientRect();
  return { x: rect.x - 12, y: rect.y - 12, width: rect.width + 24, height: rect.height + 24 };
});
await page.screenshot({ path: "shots/menu-265.png", clip });
await browser.close();
