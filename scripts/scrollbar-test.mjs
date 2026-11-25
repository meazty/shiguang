import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.mouse.move(1100, 120);
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: "shots/scrollbar-idle.png" });
await page.mouse.move(180, 520);
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: "shots/scrollbar-hover.png" });
console.log(
  await page.evaluate(() => {
    const nav = document.querySelector("aside nav");
    return nav
      ? {
          overflowY: getComputedStyle(nav).overflowY,
          scrollbarWidth: getComputedStyle(nav).scrollbarWidth,
          scrollbarColor: getComputedStyle(nav).scrollbarColor,
        }
      : null;
  }),
);
await browser.close();
