import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const id = "c192b37a-beda-4ab1-94ae-6739ef810291";

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));

const title = await page.$(".page-title");
const box = await title.boundingBox();
await page.mouse.move(box.x + 40, box.y + 10);
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => {
  const row = document.querySelector(".group\\/head > div.h-7");
  [...row.querySelectorAll("button")].find((b) => b.textContent.includes("封面"))?.click();
});

await page.waitForFunction(
  () =>
    [...document.querySelectorAll('[role="dialog"] button')].some(
      (b) => b.textContent.trim() === "图库",
    ),
  { timeout: 8000 },
);
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((b) => b.textContent.trim() === "图库")
    ?.click();
});
await new Promise((r) => setTimeout(r, 1500));
const thumbs = await page.evaluate(
  () => document.querySelectorAll('[role="dialog"] .grid button').length,
);
await page.evaluate(() => {
  document.querySelector('[role="dialog"] .grid button')?.click();
});
await new Promise((r) => setTimeout(r, 900));
const cover = await page.evaluate(async () => {
  const data = await (await fetch(`/api/pages/${location.pathname.split("/").pop()}`)).json();
  return data.page?.cover ?? null;
});
console.log("gallery thumbs:", thumbs, "cover:", cover);
await page.screenshot({ path: "shots/cover-from-gallery.png" });

await fetch(`${base}/api/pages/${id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ cover: null, coverY: 50 }),
});
await browser.close();
