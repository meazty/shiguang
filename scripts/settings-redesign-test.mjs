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
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "数据")?.click();
});
await new Promise((r) => setTimeout(r, 700));

await page.evaluate(() => {
  const scroller = [...document.querySelectorAll("div")].find(
    (el) =>
      el.scrollHeight > el.clientHeight + 20 &&
      getComputedStyle(el).overflowY === "auto" &&
      el.querySelector("section"),
  );
  scroller?.scrollBy(0, 250);
});
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/settings-redesign.png" });

const info = await page.evaluate(() => {
  const cards = [...document.querySelectorAll(".rounded-\\[10px\\]")];
  return cards.map((card) => {
    const rect = card.getBoundingClientRect();
    return {
      title: card.querySelector("p")?.textContent,
      height: Math.round(rect.height),
      width: Math.round(rect.width),
    };
  });
});
console.log("cards:", JSON.stringify(info));
await browser.close();
