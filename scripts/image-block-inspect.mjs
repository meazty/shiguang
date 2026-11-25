import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/db127835-8736-4d19-a0dc-ef99438f736e", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1200));
console.log(
  await page.evaluate(() => {
    const block = document.querySelector('[data-content-type="image"]');
    const img = block?.querySelector("img");
    return {
      html: block?.outerHTML.slice(0, 1800),
      img: img
        ? {
            width: Math.round(img.getBoundingClientRect().width),
            height: Math.round(img.getBoundingClientRect().height),
          }
        : null,
    };
  }),
);
await page.screenshot({ path: "shots/image-block-current.png" });
await browser.close();
