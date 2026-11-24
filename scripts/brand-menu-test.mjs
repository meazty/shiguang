import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const ws = await (await fetch(`${base}/api/workspaces`)).json();
const name = ws.workspaces?.[0]?.name ?? "拾光";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  "visible contains name:",
  await page.evaluate((value) => document.body.innerText.includes(value), name),
);

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = false;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
const hidden = await page.evaluate((value) => ({
  containsName: document.body.innerText.includes(value),
  headerText: document.querySelector("aside > div")?.textContent?.trim(),
}), name);
console.log("hidden:", JSON.stringify(hidden));

const buttons = await page.$$("aside > div button");
if (buttons[0]) await buttons[0].click();
await new Promise((r) => setTimeout(r, 300));
console.log(
  "menu opens when hidden:",
  await page.evaluate(() => Boolean(document.querySelector(".lm-popover"))),
);
await page.screenshot({ path: "shots/brand-hidden-menu.png" });

await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.showBrand = true;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
});
await browser.close();
