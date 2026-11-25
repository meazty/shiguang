import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/db127835-8736-4d19-a0dc-ef99438f736e", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
const box = await page.$eval('[data-content-type="image"] img', (img) => {
  const rect = img.getBoundingClientRect();
  return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
});
await page.mouse.move(box.x + box.w / 2, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 500));
console.log(
  "tools:",
  await page.evaluate(() => Boolean(document.querySelector(".lm-image-tools"))),
);
await page.screenshot({ path: "shots/image-tools.png" });
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-image-width")]
    .find((button) => button.textContent?.trim() === "50")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  "width:",
  await page.evaluate(() =>
    Math.round(
      document.querySelector('[data-content-type="image"] img')?.getBoundingClientRect()
        .width ?? 0,
    ),
  ),
);
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-image-tool")]
    .find((button) => button.getAttribute("title") === "图注")
    ?.click();
});
await new Promise((r) => setTimeout(r, 250));
const input = await page.$(".lm-image-caption input");
if (input) {
  await input.click({ clickCount: 3 });
  await input.type("新的图注");
  await page.keyboard.press("Enter");
}
await new Promise((r) => setTimeout(r, 700));
console.log(
  "caption:",
  await page.evaluate(
    () => document.querySelector(".bn-file-caption")?.textContent,
  ),
);
await page.screenshot({ path: "shots/image-tools-result.png" });
await browser.close();
