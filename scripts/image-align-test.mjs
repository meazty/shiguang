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
await new Promise((r) => setTimeout(r, 900));
const img = await page.$('[data-content-type="image"] img');
const box = await img.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-image-tool")]
    .find((button) => button.getAttribute("title") === "居中")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => {
    const block = document.querySelector('[data-content-type="image"]');
    const figure = block?.querySelector("figure");
    return {
      outer: block?.outerHTML.slice(0, 400),
      figureAlign: figure ? getComputedStyle(figure).textAlign : null,
      parentAlign: block ? getComputedStyle(block.parentElement).textAlign : null,
    };
  }),
);
await page.screenshot({ path: "shots/image-align-center.png" });
await browser.close();
