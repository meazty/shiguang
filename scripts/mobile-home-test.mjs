import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
console.log(
  await page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .filter((button) => ["最近更新", "收藏", "日记", "笔记"].some((label) => button.textContent?.includes(label)))
      .slice(0, 4)
      .map((button) => ({
        text: button.textContent?.trim(),
        height: Math.round(button.getBoundingClientRect().height),
        width: Math.round(button.getBoundingClientRect().width),
      })),
  ),
);
await page.screenshot({ path: "shots/home-mobile-tabs.png" });
await browser.close();
