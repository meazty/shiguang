import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";

const api = await (await fetch(`${base}/api/search?q=%E5%8C%BA%E5%9D%97`)).json();
console.log(
  api.pages.map((page) => ({
    title: page.title || "(空)",
    snippet: page.snippet,
  })),
);

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 700));

await page.keyboard.down("Control");
await page.keyboard.press("KeyK");
await page.keyboard.up("Control");
await new Promise((resolve) => setTimeout(resolve, 500));
await page.keyboard.type("区块");
await new Promise((resolve) => setTimeout(resolve, 900));

const info = await page.evaluate(() => ({
  marks: document.querySelectorAll("mark").length,
  snippetText: document.querySelector("mark")?.closest("span")?.textContent ?? null,
}));
console.log(JSON.stringify(info));
await page.screenshot({ path: "shots/search-snippet.png" });
await browser.close();
