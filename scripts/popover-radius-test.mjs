import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.evaluateOnNewDocument(() => {
  localStorage.setItem(
    "lumen-settings",
    JSON.stringify({
      radiusControl: "none",
      radiusCard: "large",
      radiusPopover: "small",
      radiusModal: "large",
    }),
  );
});
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
const button = await page.$("aside button");
await button.click();
await new Promise((r) => setTimeout(r, 300));
console.log(
  await page.evaluate(() => {
    const el = document.querySelector(".lm-popover");
    return el ? getComputedStyle(el).borderRadius : null;
  }),
);
await browser.close();
