import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/45cb6119-7d78-4c60-80b3-32d749aa6316", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
console.log(
  await page.evaluate(() => {
    const text = document.body.innerText;
    const index = text.indexOf("反向链接");
    return index >= 0 ? text.slice(index, index + 300) : "no backlinks";
  }),
);
await page.screenshot({ path: "shots/backlinks.png" });
await browser.close();
