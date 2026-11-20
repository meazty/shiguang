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
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200)));

const pages = await (await fetch(base + "/api/pages")).json();
const main = pages.pages.find((p) => p.title.includes("安放")) ?? pages.pages[0];
await page.goto(`${base}/p/${main.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1300));

// 页头「更多」弹出框
await page.click('[title="更多"]');
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/popover-page.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));

// 块菜单
const first = await page.$('[data-id="b0"]');
const box = await first.boundingBox();
await page.mouse.move(box.x + 60, box.y + 8);
await new Promise((r) => setTimeout(r, 400));
const grips = await page.$$(".lm-handle-btn");
if (grips.length >= 2) {
  await grips[1].click();
  await new Promise((r) => setTimeout(r, 450));
  await page.screenshot({ path: "shots/popover-block.png" });
  await page.keyboard.press("Escape");
}

await browser.close();
