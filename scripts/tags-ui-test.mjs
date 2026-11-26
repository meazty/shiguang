import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/tags", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => ({
    text: document.body.innerText.slice(-400),
    rows: document.querySelectorAll("div.border-b").length,
  })),
);
await page.screenshot({ path: "shots/tags-management.png" });
await browser.close();
