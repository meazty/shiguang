import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
const read = () =>
  page.evaluate(() => ({
    tabs: [...document.querySelectorAll("section button")].map((b) =>
      b.textContent?.trim(),
    ),
    rows: document.querySelectorAll("section a[href^='/p/']").length,
    titles: [...document.querySelectorAll("section a[href^='/p/']")].slice(0, 3).map(
      (a) => a.textContent?.trim(),
    ),
  }));
console.log("recent:", await read());
await page.evaluate(() => {
  [...document.querySelectorAll("section button")]
    .find((b) => b.textContent?.includes("收藏"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log("favorites:", await read());
await page.evaluate(() => {
  [...document.querySelectorAll("section button")]
    .find((b) => b.textContent?.includes("笔记"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log("notes:", await read());
await page.screenshot({ path: "shots/home-tabs.png" });
await browser.close();
