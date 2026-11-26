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
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "附件")
    ?.click();
});
await new Promise((r) => setTimeout(r, 3000));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((button) => button.textContent?.trim() === "引用")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return dialog?.innerText.match(/引用位置[\s\S]{0,300}/)?.[0];
  }),
);
await page.screenshot({ path: "shots/attachment-references.png" });
await browser.close();
