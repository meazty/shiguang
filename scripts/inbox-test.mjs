import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/inbox", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
console.log(
  await page.evaluate(() => ({
    text: document.body.innerText.match(/收集箱[\s\S]{0,300}/)?.[0],
    items: document.querySelectorAll("article").length,
  })),
);
await page.screenshot({ path: "shots/inbox.png" });
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.includes("转为页面"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 1200));
console.log("url", await page.evaluate(() => location.pathname));
await browser.close();
