import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: "shots/sidebar-layout-v2.png" });
console.log(
  "brand area:",
  await page.evaluate(() => document.querySelector("aside > div")?.innerText),
);
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll("aside button")];
  buttons.find((b) => b.textContent?.includes("工作"))?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log(
  "menu open:",
  await page.evaluate(() => Boolean(document.querySelector(".lm-popover"))),
);
await page.screenshot({ path: "shots/sidebar-layout-menu.png" });
await browser.close();
