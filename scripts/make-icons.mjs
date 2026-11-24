import fs from "node:fs";
import puppeteer from "puppeteer-core";

const svg = fs.readFileSync("src/app/icon.svg", "utf8");
fs.mkdirSync("public/icons", { recursive: true });

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});

async function render(size, scale, file) {
  const page = await browser.newPage();
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(
    `<html><body style="margin:0;width:${size}px;height:${size}px;background:#1f1f1f;display:flex;align-items:center;justify-content:center;overflow:hidden">
       <div style="width:${Math.round(size * scale)}px;height:${Math.round(size * scale)}px">${svg}</div>
     </body></html>`,
  );
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log(file, fs.statSync(file).size);
}

await render(192, 1.0, "public/icons/icon-192.png");
await render(512, 1.0, "public/icons/icon-512.png");
await render(512, 0.72, "public/icons/icon-maskable-512.png");
await browser.close();
