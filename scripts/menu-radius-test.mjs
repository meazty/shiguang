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
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await page.waitForSelector(".bn-editor");
await new Promise((r) => setTimeout(r, 900));

const blocks = await page.$$(".bn-block-content");
await blocks[blocks.length - 1].click();
await page.keyboard.press("End");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 500));

async function read() {
  return page.evaluate(() => {
    const icon = document.querySelector(".lm-menu-icon");
    const menu = document.querySelector(".lm-menu");
    return {
      iconRadius: icon ? getComputedStyle(icon).borderRadius : null,
      menuRadius: menu ? getComputedStyle(menu).borderRadius : null,
      scrollbarWidth: menu ? getComputedStyle(menu).scrollbarWidth : null,
    };
  });
}

console.log("medium:", JSON.stringify(await read()));
await page.evaluate(() => {
  document.documentElement.dataset.radius = "none";
});
await new Promise((r) => setTimeout(r, 200));
console.log("none:", JSON.stringify(await read()));
await page.evaluate(() => {
  document.documentElement.dataset.radius = "large";
});
await new Promise((r) => setTimeout(r, 200));
console.log("large:", JSON.stringify(await read()));
await page.evaluate(() => {
  document.documentElement.dataset.radius = "medium";
});

await browser.close();
