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
  waitUntil: "domcontentloaded",
});
await page.waitForSelector(".bn-editor", { timeout: 20000 });
await new Promise((resolve) => setTimeout(resolve, 1200));

const block = await page.$('[data-id="b0"] .bn-block-content');
await block.click();
await page.keyboard.press("End");
await page.keyboard.type(" /图");
await new Promise((resolve) => setTimeout(resolve, 900));

const found = await page.evaluate(() =>
  document.body.innerText.includes("粘贴、拖入或从本地选择"),
);
console.log("slash item visible:", found);
await page.screenshot({ path: "shots/slash-image.png" });
await browser.close();
