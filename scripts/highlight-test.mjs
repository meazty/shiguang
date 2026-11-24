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
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 1600));

const on = await page.evaluate(() => {
  const tokens = document.querySelectorAll('[data-content-type="codeBlock"] span[class*="hljs-"]');
  const keyword = document.querySelector('[data-content-type="codeBlock"] .hljs-keyword');
  return {
    tokens: tokens.length,
    keywordColor: keyword ? getComputedStyle(keyword).color : null,
    dataset: document.documentElement.dataset.codeHighlight,
  };
});
console.log("highlight on:", JSON.stringify(on));

const block = await page.$('[data-content-type="codeBlock"]');
const box = await block.boundingBox();
await page.mouse.move(box.x + 140, box.y + 40);
await new Promise((resolve) => setTimeout(resolve, 600));
await page.screenshot({ path: "shots/code-highlight.png" });

/* toggle off through the settings API the app uses */
const off = await page.evaluate(() => {
  const raw = localStorage.getItem("lumen-settings");
  const settings = raw ? JSON.parse(raw) : {};
  settings.codeHighlight = false;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
  document.documentElement.dataset.codeHighlight = "0";
  window.dispatchEvent(new Event("lumen:settings"));
  return true;
});
await new Promise((resolve) => setTimeout(resolve, 700));
const after = await page.evaluate(() => ({
  tokens: document.querySelectorAll('[data-content-type="codeBlock"] span[class*="hljs-"]').length,
}));
console.log("toggled off:", JSON.stringify({ off, ...after }));

await page.evaluate(() => {
  const raw = localStorage.getItem("lumen-settings");
  const settings = raw ? JSON.parse(raw) : {};
  settings.codeHighlight = true;
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
  document.documentElement.dataset.codeHighlight = "1";
  window.dispatchEvent(new Event("lumen:settings"));
});
await new Promise((resolve) => setTimeout(resolve, 700));
console.log(
  "toggled on:",
  JSON.stringify(
    await page.evaluate(() => ({
      tokens: document.querySelectorAll('[data-content-type="codeBlock"] span[class*="hljs-"]').length,
    })),
  ),
);
await browser.close();
