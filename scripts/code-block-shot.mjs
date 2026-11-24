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
await new Promise((resolve) => setTimeout(resolve, 1200));

const block = await page.$('[data-content-type="codeBlock"]');
const box = await block.boundingBox();
await page.mouse.move(box.x + 140, box.y + 40);
await new Promise((resolve) => setTimeout(resolve, 600));
await page.screenshot({ path: "shots/code-block.png" });
await browser.close();
