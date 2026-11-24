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
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));

await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('header button[title="更多"]')];
  buttons[0]?.click();
});
await new Promise((r) => setTimeout(r, 400));

const info = await page.evaluate(() => {
  const search = document.querySelector(".lm-popover-search");
  const menu = document.querySelector(".lm-popover");
  if (!search || !menu) return null;
  const s = getComputedStyle(search);
  return {
    height: Math.round(search.getBoundingClientRect().height),
    margin: s.margin,
    menuWidth: Math.round(menu.getBoundingClientRect().width),
    inputFont: getComputedStyle(search.querySelector("input")).fontSize,
  };
});
console.log(JSON.stringify(info));
const clip = await page.evaluate(() => {
  const menu = document.querySelector(".lm-popover");
  const rect = menu.getBoundingClientRect();
  return { x: rect.x - 10, y: rect.y - 10, width: rect.width + 20, height: rect.height + 20 };
});
await page.screenshot({ path: "shots/page-menu-search.png", clip });
await browser.close();
