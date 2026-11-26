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
    .find((button) => button.textContent?.trim() === "备份")
    ?.click();
});
await new Promise((r) => setTimeout(r, 900));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return dialog?.innerText.match(/数据正常[^\n]*|最近备份[^\n]*/g);
  }),
);
await page.screenshot({ path: "shots/backup-health.png" });
await browser.close();
