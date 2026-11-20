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
page.on("pageerror", (event) => console.log("PAGEERROR", event.message.slice(0, 200)));

const pages = await (await fetch(base + "/api/pages")).json();
const main = pages.pages.find((p) => p.title.includes("安放")) ?? pages.pages[0];
const url = `${base}/p/${main.id}`;

await page.goto(url, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1300));

await page.click('[aria-label="设置"]');
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/settings.png" });
await page.click('[aria-label="关闭设置"]');
await new Promise((r) => setTimeout(r, 500));

await page.click('[title="更多"]');
await new Promise((r) => setTimeout(r, 450));
await page.screenshot({ path: "shots/more-menu.png" });

await page.goto(url, { waitUntil: "domcontentloaded" });
await page.evaluate(() => {
  const settings = JSON.parse(localStorage.getItem("lumen-settings") || "{}");
  settings.theme = "dark";
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
  document.documentElement.classList.add("dark");
});
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: "shots/editor-dark.png" });

await browser.close();
