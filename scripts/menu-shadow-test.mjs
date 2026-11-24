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
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 1400));

const block = await page.$('[data-id="b0"] .bn-block-content');
await block.click();
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("/");
await new Promise((resolve) => setTimeout(resolve, 700));
await page.screenshot({ path: "shots/slash-menu-shadow.png" });

const shadow = await page.evaluate(() => {
  const menu = document.querySelector(".lm-menu");
  return menu ? getComputedStyle(menu).boxShadow : null;
});
console.log("menu shadow:", shadow);
await browser.close();
