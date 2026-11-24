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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));

const rowInfo = await page.evaluate(() => {
  const row = document.querySelector("nav a[href^='/p/']")?.parentElement;
  if (!row) return null;
  return { text: row.textContent };
});
console.log("row:", JSON.stringify(rowInfo));

const row = await page.$("nav a[href^='/p/']");
const container = await row.evaluateHandle((el) => el.parentElement);
const el = container.asElement();
const box = await el.boundingBox();
await page.mouse.move(box.x + 60, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 250));
await (await el.$('[aria-label="页面更多"]')).click();
await new Promise((r) => setTimeout(r, 400));

const menu = await page.evaluate(() => {
  const root = document.querySelector(".page-row-menu");
  if (!root) return null;
  const rows = [...root.querySelectorAll(".lm-popover-item")].map((item) => {
    const rect = item.getBoundingClientRect();
    const style = getComputedStyle(item);
    return {
      label: item.querySelector(".lm-popover-label")?.textContent,
      shortcut: item.querySelector(".lm-popover-shortcut")?.textContent ?? null,
      height: Math.round(rect.height),
      fontSize: style.fontSize,
      gap: style.columnGap,
    };
  });
  return {
    width: Math.round(root.getBoundingClientRect().width),
    rows,
    separators: root.querySelectorAll(".lm-popover-sep").length,
    font: getComputedStyle(root).fontFamily.slice(0, 40),
    foot: root.querySelector(".lm-popover-foot")?.textContent,
  };
});
console.log(JSON.stringify(menu, null, 1));
await page.screenshot({ path: "shots/sidebar-menu-2.png" });

await browser.close();
