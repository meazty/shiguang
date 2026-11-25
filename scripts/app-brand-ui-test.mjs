import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const identity = await (await fetch(`${base}/api/app-identity`)).json();
console.log("identity:", identity);

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 800, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  "brand area:",
  await page.evaluate(() => document.querySelector("aside > div")?.innerText),
);
await page.screenshot({ path: "shots/sidebar-app-brand.png" });

await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  "overflow 800:",
  await page.evaluate(() => {
    const nav = document.querySelector('[role="dialog"] nav');
    return nav ? { client: nav.clientHeight, scroll: nav.scrollHeight } : null;
  }),
);
await page.keyboard.press("Escape");

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = false;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  "hidden brand:",
  await page.evaluate(() => document.querySelector("aside > div")?.innerText),
);
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = true;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 500));
console.log(
  "login brand:",
  await page.evaluate(() => document.body.innerText.slice(0, 80)),
);
await browser.close();
