import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/afe78279-f444-4f68-8015-e862d7e51314", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
console.log(
  await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.clientWidth,
    headerButtons: [...document.querySelectorAll("header button")].map((button) => ({
      title: button.getAttribute("title"),
      right: Math.round(button.getBoundingClientRect().right),
    })),
  })),
);
await page.screenshot({ path: "shots/page-mobile.png" });
await browser.close();
