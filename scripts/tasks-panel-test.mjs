import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/tasks", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));
console.log(
  await page.evaluate(() => ({
    text: document.body.innerText.slice(0, 500),
    openButtons: document.querySelectorAll('[aria-label="标记为完成"]').length,
  })),
);
await page.screenshot({ path: "shots/tasks-panel.png" });
await page.evaluate(() => {
  document.querySelector('[aria-label="标记为完成"]')?.click();
});
await new Promise((r) => setTimeout(r, 900));
console.log(
  "after:",
  await page.evaluate(() => document.body.innerText.slice(0, 260)),
);
await page.screenshot({ path: "shots/tasks-panel-after.png" });
await browser.close();
