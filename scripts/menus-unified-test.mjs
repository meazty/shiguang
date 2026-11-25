import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const pageId = "1ee89246-7ec1-4738-9e7c-f00171b08434";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));

/* slash menu */
await page.click(".bn-editor");
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/menus-unified-slash.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 200));

/* block menu */
const box = await page.$eval(".bn-block-content", (el) => {
  const rect = el.getBoundingClientRect();
  return { x: rect.x, y: rect.y, h: rect.height };
});
await page.mouse.move(box.x + 20, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 300));
await page.click('button[title*="拖动排序"]');
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/menus-unified-block.png" });
await page.keyboard.press("Escape");

/* text selection toolbar */
await page.evaluate(() => {
  const target = [...document.querySelectorAll(".bn-inline-content")].find(
    (el) => el.textContent?.includes("普通正文"),
  );
  if (!target) return;
  const range = document.createRange();
  range.selectNodeContents(target);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  document.dispatchEvent(new Event("selectionchange"));
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "shots/menus-unified-toolbar.png" });
await browser.close();
