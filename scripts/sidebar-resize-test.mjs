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
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1000));
const width = () =>
  page.evaluate(() =>
    Math.round(
      document.querySelector("aside")?.getBoundingClientRect().width ?? 0,
    ),
  );
console.log("initial width:", await width());
const handle = await page.$(".sidebar-resizer");
const box = await handle.boundingBox();
if (box) {
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + 200, {
    steps: 8,
  });
  await page.mouse.up();
}
await new Promise((r) => setTimeout(r, 500));
console.log("resized width:", await width());
await page.screenshot({ path: "shots/sidebar-resized.png" });

await page.click('button[title^="隐藏侧边栏"]');
await new Promise((r) => setTimeout(r, 500));
console.log(
  "hidden:",
  await page.evaluate(() => ({
    aside: Boolean(document.querySelector("aside")),
    showButton: Boolean(document.querySelector(".sidebar-show-btn")),
    main: Math.round(
      document.querySelector("main")?.getBoundingClientRect().width ?? 0,
    ),
  })),
);
await page.screenshot({ path: "shots/sidebar-hidden.png" });
await page.click(".sidebar-show-btn");
await new Promise((r) => setTimeout(r, 500));
console.log("shown width:", await width());
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
console.log("after reload width:", await width());
await browser.close();
