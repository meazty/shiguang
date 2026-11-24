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
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));

async function openMenu() {
  await page.evaluate(() => {
    document.querySelector('header button[title="更多"]')?.click();
  });
  await new Promise((r) => setTimeout(r, 300));
}

await openMenu();
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-popover .lm-popover-item")]
    .find((b) => b.textContent.includes("移动到"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
const move = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  return dialog
    ? {
        title: dialog.querySelector("h2")?.textContent,
        hasRoot: dialog.textContent.includes("顶层"),
        rows: dialog.querySelectorAll("button").length,
        svgIcons: dialog.querySelectorAll("svg").length,
      }
    : null;
});
console.log("move dialog:", JSON.stringify(move));
await page.screenshot({ path: "shots/move-picker.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));

await openMenu();
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-popover .lm-popover-item")]
    .find((b) => b.textContent.includes("链接到页面"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
const link = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  return dialog
    ? {
        title: dialog.querySelector("h2")?.textContent,
        hasRoot: dialog.textContent.includes("顶层"),
        tablerText: dialog.textContent.includes("tabler:"),
        svgIcons: dialog.querySelectorAll("svg").length,
      }
    : null;
});
console.log("link dialog:", JSON.stringify(link));
await page.screenshot({ path: "shots/link-picker-icons.png" });

await browser.close();
