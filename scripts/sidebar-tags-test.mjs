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
  "sidebar tags:",
  await page.evaluate(() =>
    [...document.querySelectorAll("aside a")]
      .filter((a) => a.textContent?.trim().startsWith("#"))
      .map((a) => ({ text: a.textContent?.trim(), href: a.getAttribute("href") })),
  ),
);
await page.screenshot({ path: "shots/sidebar-tags.png" });
await page.evaluate(() => {
  [...document.querySelectorAll("aside a")]
    .find((a) => a.textContent?.trim() === "#设计")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log("filtered url:", await page.evaluate(() => location.search));
await page.evaluate(() => {
  [...document.querySelectorAll("aside button")]
    .find((button) => button.textContent?.includes("新建页面") && !button.getAttribute("title"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "template modal:",
  await page.evaluate(() =>
    [...document.querySelectorAll('[role="dialog"]')].some((dialog) =>
      dialog.textContent?.includes("选择模板"),
    ),
  ),
);
await page.screenshot({ path: "shots/sidebar-template.png" });
await browser.close();
