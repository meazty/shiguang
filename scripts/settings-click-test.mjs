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
await page.setViewport({ width: 1440, height: 1000 });
page.on("console", (message) => {
  if (message.type() === "error") console.log("CONSOLE", message.text().slice(0, 300));
});
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 500)));
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
const btn = await page.$('button[title="设置"]');
console.log("settings button:", Boolean(btn));
await btn?.click();
await new Promise((r) => setTimeout(r, 800));
const state = await page.evaluate(() => ({
  dialogs: document.querySelectorAll('[role="dialog"]').length,
  hasTitle: document.body.innerText.includes("偏好"),
  bodyText: document.body.innerText.slice(0, 80),
}));
console.log(JSON.stringify(state));
await page.screenshot({ path: "shots/settings-broken.png" });
await browser.close();
