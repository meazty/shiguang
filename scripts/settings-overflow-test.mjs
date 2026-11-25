import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  await page.evaluate(() => {
    const nav = document.querySelector('[role="dialog"] nav');
    const modal = document.querySelector('.surface[role="dialog"]');
    return {
      navClient: nav?.clientHeight,
      navScroll: nav?.scrollHeight,
      overflow: nav ? nav.scrollHeight - nav.clientHeight : null,
      modal: modal ? Math.round(modal.getBoundingClientRect().height) : null,
      items: nav?.querySelectorAll("button").length,
    };
  }),
);
await browser.close();
