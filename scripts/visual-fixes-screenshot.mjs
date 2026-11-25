import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1600));
await page.screenshot({ path: "shots/fix-inline.png" });

await page.evaluate(() => {
  const el = [...document.querySelectorAll("*")]
    .filter((candidate) => candidate.scrollHeight > candidate.clientHeight + 100)
    .sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  el.id = "scroller";
  el.scrollTop = 1150;
});
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/fix-table.png" });

await page.evaluate(() => {
  document.getElementById("scroller").scrollTop = 1550;
});
await new Promise((r) => setTimeout(r, 300));
const img = await page.$('[data-content-type="image"]');
if (img) await img.click();
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "shots/fix-image.png" });

await page.evaluate(() => {
  document.getElementById("scroller").scrollTop = 3000;
});
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/fix-divider.png" });
await browser.close();
