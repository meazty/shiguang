import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.keyboard.down("Control");
await page.keyboard.press("k");
await page.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.type("页面排版");
await new Promise((r) => setTimeout(r, 350));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "AI" || button.textContent?.trim() === "AI…")
    ?.click();
});
await new Promise((r) => setTimeout(r, 9000));
console.log(
  await page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .filter((button) => button.textContent?.includes("页面"))
      .slice(-3)
      .map((button) => button.textContent?.trim()),
  ),
);
await page.screenshot({ path: "shots/semantic-search.png" });
await browser.close();
