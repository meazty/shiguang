import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/c192b37a-beda-4ab1-94ae-6739ef810291", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1200));
const arrows = await page.$$('header button[aria-haspopup="menu"]');
console.log("breadcrumb arrows:", arrows.length);
if (arrows[0]) {
  const box = await arrows[0].boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await new Promise((r) => setTimeout(r, 500));
  console.log(
    "siblings:",
    await page.evaluate(() =>
      [...document.querySelectorAll('header [role="menuitem"]')].map((node) =>
        node.textContent?.trim(),
      ),
    ),
  );
  await page.screenshot({ path: "shots/breadcrumb-siblings.png" });
}
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "数据维护")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  "cleanup:",
  await page.evaluate(() => ({
    heading: document.body.innerText.includes("页面清理"),
    count: document.body.innerText.match(/找到 (\d+) 个可清理页面/)?.[1],
    button: Boolean(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "移入回收站",
      ),
    ),
  })),
);
await page.screenshot({ path: "shots/settings-data-cleanup.png" });
await browser.close();
