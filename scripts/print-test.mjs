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
await new Promise((r) => setTimeout(r, 800));
await page.emulateMediaType("print");
await new Promise((r) => setTimeout(r, 400));
console.log(
  await page.evaluate(() => {
    const box = (selector) => {
      const node = document.querySelector(selector);
      return node ? getComputedStyle(node).display : null;
    };
    return {
      sidebar: box(".sidebar-shell"),
      header: box(".page-shell > header"),
      mainOverflow: document.querySelector(".app-main")
        ? getComputedStyle(document.querySelector(".app-main")).overflow
        : null,
      backlinks: box(".page-backlinks"),
      width: document.querySelector(".page-shell")?.getBoundingClientRect().width,
    };
  }),
);
await page.screenshot({ path: "shots/print-preview.png", fullPage: true });
await browser.close();
