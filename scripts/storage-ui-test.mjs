import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((p) => p.title === "哈哈") ?? pages.pages[0];

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 140)));
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

/* cover picker */
const title = await page.$(".page-title");
const titleBox = await title.boundingBox();
await page.mouse.move(titleBox.x + 40, titleBox.y + 10);
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => {
  const row = document.querySelector(".group\\/head > div.h-7");
  [...row.querySelectorAll("button")].find((b) => b.textContent.includes("封面"))?.click();
});
await new Promise((r) => setTimeout(r, 900));
const cover = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  const tabs = [...dialog.querySelectorAll("button")]
    .map((b) => b.textContent.trim())
    .filter((t) => ["画廊", "图库", "上传", "链接"].includes(t));
  const libraryTab = [...dialog.querySelectorAll("button")].find((b) => b.textContent.trim() === "图库");
  libraryTab?.click();
  return {
    tabs,
    thumbs: dialog.querySelectorAll(".grid button").length,
  };
});
await new Promise((r) => setTimeout(r, 400));
console.log("cover:", JSON.stringify(cover));
await page.screenshot({ path: "shots/cover-gallery-tab.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));

/* settings storage */
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "数据")?.click();
});
await new Promise((r) => setTimeout(r, 700));
const storage = await page.evaluate(() => {
  const text = document.body.innerText;
  return {
    hasSection: text.includes("存储"),
    hasEndpoint: text.includes("rustfs.vado.top"),
    hasBucket: text.includes("images"),
    hasTest: [...document.querySelectorAll("button")].some((b) => b.textContent.includes("测试连接")),
  };
});
console.log("settings:", JSON.stringify(storage));
await page.screenshot({ path: "shots/settings-storage.png" });

await browser.close();
