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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));
const info = await page.evaluate(() => {
  const cover = Array.from(document.querySelectorAll("div")).find((node) =>
    String(node.className).includes("group/cover"),
  );
  const head = document.querySelector(".group\\/head");
  const icon = head?.querySelector(".group\\/icon");
  const row = head?.querySelector("div.h-7");
  const iconRect = icon?.getBoundingClientRect();
  const rowRect = row?.getBoundingClientRect();
  return {
    coverHeight: cover ? Math.round(cover.getBoundingClientRect().height) : null,
    gap: iconRect && rowRect ? Math.round(rowRect.top - iconRect.bottom) : null,
    rowTop: rowRect ? Math.round(rowRect.top) : null,
  };
});
console.log(JSON.stringify(info));
await browser.close();
