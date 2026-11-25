import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
console.log(
  "tabs:",
  await page.evaluate(() =>
    [...document.querySelectorAll("section button")]
      .filter((button) => button.textContent?.includes("最近更新") || button.textContent?.includes("收藏") || button.textContent?.trim().startsWith("日记") || button.textContent?.trim().startsWith("笔记"))
      .map((button) => button.textContent?.trim()),
  ),
);
await page.evaluate(() => {
  [...document.querySelectorAll("section button")]
    .find((button) => button.textContent?.includes("日记"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "diary list:",
  await page.evaluate(() =>
    [...document.querySelectorAll("section a")].map((link) =>
      link.textContent?.trim(),
    ),
  ),
);
await page.screenshot({ path: "shots/home-diary-tab.png" });
await browser.close();
