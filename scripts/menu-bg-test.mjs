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
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

const row = await page.$('nav a[href^="/p/"]');
const container = await row.evaluateHandle((el) => el.parentElement);
const el = container.asElement();
const box = await el.boundingBox();
await page.mouse.move(box.x + 60, box.y + box.height / 2);
await (await el.$('[aria-label="页面更多"]')).click();
await new Promise((r) => setTimeout(r, 600));

console.log(
  await page.evaluate(() => {
    const menu = document.querySelector(".page-row-menu");
    const style = getComputedStyle(menu);
    return JSON.stringify({
      bg: style.backgroundColor,
      opacity: style.opacity,
      animation: style.animationName,
      fill: style.animationFillMode,
      bgVar: getComputedStyle(document.documentElement)
        .getPropertyValue("--lm-bg")
        .trim(),
      mixBlend: style.mixBlendMode,
      backdrop: style.backdropFilter,
    });
  }),
);
await browser.close();
