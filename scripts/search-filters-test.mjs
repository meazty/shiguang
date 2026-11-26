import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/search?q=tag%3ASaaS", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
console.log(
  await page.evaluate(() => document.body.innerText.match(/搜索[\s\S]{0,400}/)?.[0]),
);
await page.screenshot({ path: "shots/search-filters.png" });
await browser.close();
