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
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 1200));

const icon = await page.$('[title="设置图标"]');
const box = await icon.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((resolve) => setTimeout(resolve, 500));

const info = await page.evaluate(() => {
  const icon = document.querySelector('[title="设置图标"]');
  const remove = document.querySelector('[title="移除图标"]');
  if (!icon || !remove) return null;
  const a = icon.getBoundingClientRect();
  const b = remove.getBoundingClientRect();
  return {
    icon: { left: Math.round(a.left), top: Math.round(a.top), right: Math.round(a.right), bottom: Math.round(a.bottom) },
    remove: { left: Math.round(b.left), top: Math.round(b.top), width: Math.round(b.width) },
    distanceFromIconTopRight: {
      x: Math.round(b.left - a.right),
      y: Math.round(b.top - a.top),
    },
  };
});
console.log(JSON.stringify(info, null, 1));

const clip = await page.evaluate(() => {
  const icon = document.querySelector('[title="设置图标"]').getBoundingClientRect();
  return { x: icon.left - 20, y: icon.top - 20, width: icon.width + 80, height: icon.height + 40 };
});
await page.screenshot({ path: "shots/icon-remove.png", clip });
await browser.close();
