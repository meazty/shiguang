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
const nav = await page.evaluate(() =>
  [...document.querySelectorAll("button")]
    .map((b) => b.textContent.trim())
    .filter((t) => ["数据", "回收站", "数据与回收站"].includes(t)),
);
console.log("nav:", JSON.stringify(nav));
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "回收站")?.click();
});
await new Promise((r) => setTimeout(r, 600));
const trash = await page.evaluate(() => ({
  heading: document.querySelector("h1, h2")?.textContent,
  hasView: [...document.querySelectorAll("button")].some((b) => b.textContent.includes("查看")),
  hasDataFile: document.body.innerText.includes("文件位置"),
}));
console.log("trash tab:", JSON.stringify(trash));
await page.screenshot({ path: "shots/settings-trash-tab.png" });
await browser.close();
