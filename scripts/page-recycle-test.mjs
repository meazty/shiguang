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
await new Promise((r) => setTimeout(r, 900));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "页面回收")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => ({
    nav: [...document.querySelectorAll('[role="dialog"] nav button')].map(
      (button) => button.textContent?.trim(),
    ),
    heading: [...document.querySelectorAll('[role="dialog"] h2')].map(
      (node) => node.textContent,
    ),
  })),
);
await page.screenshot({ path: "shots/settings-page-recycle.png" });
await browser.close();
