import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  "sidebar header:",
  await page.evaluate(() => document.querySelector("aside > div")?.innerText),
);
console.log(
  "home brand:",
  await page.evaluate(() => document.querySelector(".home-brand")?.innerText),
  await page.evaluate(() => {
    const logo = document.querySelector(".home-brand span");
    return logo ? getComputedStyle(logo).borderRadius : null;
  }),
);
await page.screenshot({ path: "shots/home-brand-plan-a.png" });

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = false;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
  document.documentElement.dataset.showBrand = "0";
});
await new Promise((r) => setTimeout(r, 300));
console.log(
  "brand hidden:",
  await page.evaluate(() => {
    const el = document.querySelector(".home-brand");
    return el ? getComputedStyle(el).display : null;
  }),
);

/* radius check */
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = true;
  settings.radiusCard = "none";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
console.log(
  "logo radius none:",
  await page.evaluate(() => {
    const logo = document.querySelector(".home-brand span");
    return logo ? getComputedStyle(logo).borderRadius : null;
  }),
);
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.radiusCard = "large";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
console.log(
  "logo radius large:",
  await page.evaluate(() => {
    const logo = document.querySelector(".home-brand span");
    return logo ? getComputedStyle(logo).borderRadius : null;
  }),
);
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.radiusCard = "medium";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await browser.close();
