import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));

const read = () =>
  page.evaluate(() => {
    const block = document.querySelector('[data-content-type="codeBlock"]');
    const label = document.querySelector(".lm-code-lang");
    if (!block || !label) return null;
    const b = block.getBoundingClientRect();
    const l = label.getBoundingClientRect();
    return {
      left: Math.round(l.left - b.left),
      top: Math.round(l.top - b.top),
      right: Math.round(b.right - l.right),
      labelHeight: Math.round(l.height),
    };
  });

console.log("idle:", JSON.stringify(await read()));
const box = await (await page.$('[data-content-type="codeBlock"]')).boundingBox();
await page.mouse.move(box.x + 80, box.y + 40);
await new Promise((r) => setTimeout(r, 400));
console.log("hover:", JSON.stringify(await read()));
await page.screenshot({ path: "shots/code-label-align.png" });
await browser.close();
