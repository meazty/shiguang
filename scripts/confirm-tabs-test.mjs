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
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: "shots/home-tabs-larger.png" });

await page.goto("http://localhost:3210/p/c192b37a-beda-4ab1-94ae-6739ef810291", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
const arrows = await page.$$('header button[aria-haspopup="menu"]');
const arrow = arrows[arrows.length - 1];
if (arrow) {
  const box = await arrow.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await new Promise((r) => setTimeout(r, 400));
  console.log(
    "heading:",
    await page.evaluate(
      () => document.querySelector("header .lm-popover-heading")?.textContent,
    ),
  );
  await page.screenshot({ path: "shots/breadcrumb-no-label.png" });
}

await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "页面回收")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "移入回收站")
    ?.click();
});
await new Promise((r) => setTimeout(r, 350));
console.log(
  "confirm:",
  await page.evaluate(() => ({
    title: [...document.querySelectorAll('[role="dialog"] h2')].map(
      (node) => node.textContent,
    ),
    native: Boolean(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "确定",
      ),
    ),
  })),
);
await page.screenshot({ path: "shots/custom-confirm.png" });
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "取消")
    ?.click();
});
await browser.close();
