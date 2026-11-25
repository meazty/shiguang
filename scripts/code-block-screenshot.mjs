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
await new Promise((r) => setTimeout(r, 1000));
await page.evaluate(() => {
  document.querySelector('[data-content-type="codeBlock"]')?.scrollIntoView({
    block: "center",
  });
});
await new Promise((r) => setTimeout(r, 500));
const box = await page.evaluate(() => {
  const el = document.querySelector('[data-content-type="codeBlock"]');
  const rect = el.getBoundingClientRect();
  return { x: rect.x, y: rect.y, h: rect.height };
});
await page.mouse.move(box.x + 120, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/code-block-final.png" });
await browser.close();
