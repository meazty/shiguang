import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(
  "http://localhost:3210/p/66f40301-17f7-437f-8ec9-dfa032a4596a?highlight=c9c6c3bb-2730-4881-836d-1e3512c27352",
  { waitUntil: "networkidle0" },
);
await new Promise((r) => setTimeout(r, 1100));
console.log(
  await page.evaluate(() => {
    const target = document.querySelector(".search-target");
    return {
      found: Boolean(target),
      text: target?.textContent?.trim().slice(0, 160),
      scrollY: document.querySelector(".app-content")?.scrollTop,
    };
  }),
);
await page.screenshot({ path: "shots/search-highlight.png" });
await browser.close();
