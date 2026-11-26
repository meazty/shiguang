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
await new Promise((r) => setTimeout(r, 5000));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((button) => button.textContent?.trim() === "预览")
    ?.click();
});
await new Promise((r) => setTimeout(r, 800));
console.log(
  await page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const preview = dialogs.at(-1);
    return {
      dialogs: dialogs.length,
      img: Boolean(preview?.querySelector("img")),
      text: preview?.innerText.slice(0, 200),
    };
  }),
);
await page.screenshot({ path: "shots/attachment-preview.png" });
await browser.close();
