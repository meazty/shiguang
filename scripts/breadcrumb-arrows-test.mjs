import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto("http://localhost:3210/p/c192b37a-beda-4ab1-94ae-6739ef810291", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1200));
const arrows = await page.$$('header button[aria-haspopup="menu"]');
for (let index = 0; index < arrows.length; index += 1) {
  const box = await arrows[index].boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await new Promise((r) => setTimeout(r, 220));
  const items = await page.evaluate(() =>
    [...document.querySelectorAll('header [role="menuitem"]')].map((node) =>
      node.textContent?.trim(),
    ),
  );
  const heading = await page.evaluate(
    () =>
      document.querySelector("header .lm-popover-heading")?.textContent ?? "",
  );
  console.log(index, heading, items);
}
await browser.close();
