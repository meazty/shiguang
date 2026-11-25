import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/80b3f73d-113f-43cd-a76b-91f2468f4244", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "添加封面")
    ?.click();
});
await new Promise((r) => setTimeout(r, 2000));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((button) => button.textContent?.trim() === "图库")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "使用中")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  "usage:",
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return dialog?.innerText.slice(0, 350);
  }),
);
await page.screenshot({ path: "shots/gallery-usage-locations.png" });
await browser.close();
