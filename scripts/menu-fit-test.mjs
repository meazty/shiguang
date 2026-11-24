import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

const row = await page.$('nav a[href^="/p/"]');
const container = await row.evaluateHandle((el) => el.parentElement);
const el = container.asElement();
const box = await el.boundingBox();
await page.mouse.move(box.x + 60, box.y + box.height / 2);
await (await el.$('[aria-label="页面更多"]')).click();
await new Promise((r) => setTimeout(r, 600));

const result = await page.evaluate(() =>
  [...document.querySelectorAll(".page-row-menu .lm-popover-item")].map((item) => {
    const label = item.querySelector(".lm-popover-label");
    const shortcut = item.querySelector(".lm-popover-shortcut");
    const rect = item.getBoundingClientRect();
    const menu = document.querySelector(".page-row-menu").getBoundingClientRect();
    return {
      label: label.textContent,
      truncated: label.scrollWidth > label.clientWidth + 1,
      labelWidth: label.clientWidth,
      shortcut: shortcut ? shortcut.textContent : null,
      shortcutFits: shortcut
        ? shortcut.getBoundingClientRect().right <= menu.right - 4
        : null,
      rowWidth: Math.round(rect.width),
    };
  }),
);
console.log(JSON.stringify(result, null, 1));
console.log(
  "menu width:",
  await page.evaluate(() =>
    Math.round(document.querySelector(".page-row-menu").getBoundingClientRect().width),
  ),
);
await browser.close();
