import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "添加封面")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((button) => button.textContent?.trim() === "图库")
    ?.click();
});
await new Promise((r) => setTimeout(r, 800));
console.log(
  "panel:",
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return {
      search: Boolean(dialog?.querySelector('input[placeholder="搜索文件名…"]')),
      count: dialog?.innerText.match(/\d+ \/ \d+/)?.[0],
      used: dialog?.innerText.includes("使用中"),
    };
  }),
);
await page.screenshot({ path: "shots/gallery-management.png" });
await browser.close();
