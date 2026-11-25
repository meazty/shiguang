import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/1ee89246-7ec1-4738-9e7c-f00171b08434`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
await page.screenshot({ path: "shots/sidebar-tab-rest.png" });
const tab = await page.$(".sidebar-edge-tab-collapse");
const box = await tab.boundingBox();
console.log("box:", box);
if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 500));
console.log(
  "hover opacity:",
  await page.evaluate(() =>
    getComputedStyle(
      document.querySelector(".sidebar-edge-tab-collapse"),
    ).opacity,
  ),
);
await page.screenshot({ path: "shots/sidebar-tab-hover.png" });
await page.click(".sidebar-edge-tab-collapse");
await new Promise((r) => setTimeout(r, 500));
const expand = await page.$(".sidebar-edge-tab-expand");
const ebox = await expand.boundingBox();
if (ebox) await page.mouse.move(ebox.x + ebox.width / 2, ebox.y + ebox.height / 2);
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/sidebar-tab-hidden.png" });
await page.click(".sidebar-edge-tab-expand");
await new Promise((r) => setTimeout(r, 400));
await browser.close();
