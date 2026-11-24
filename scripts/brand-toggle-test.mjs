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
await new Promise((r) => setTimeout(r, 800));
console.log(
  "default brand:",
  await page.evaluate(() => document.body.innerText.includes("拾光")),
);

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = false;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
const hidden = await page.evaluate(() => {
  const header = document.querySelector("aside > div");
  return {
    text: header?.textContent?.trim(),
    buttons: header?.querySelectorAll("button").length,
  };
});
console.log("hidden brand:", JSON.stringify(hidden));
await page.screenshot({ path: "shots/brand-hidden.png" });

/* restore visible */
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = true;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await browser.close();
