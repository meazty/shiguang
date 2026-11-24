import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const file = path.resolve("shots/sample-import.md");
fs.writeFileSync(file, fs.readFileSync(file, "utf8"));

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

await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 800));

/* open settings → 数据与回收站 */
await page.click('[aria-label="设置"]');
await new Promise((resolve) => setTimeout(resolve, 500));
const clicked = await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll("button"));
  const target = buttons.find((button) =>
    button.textContent?.includes("数据与回收站"),
  );
  target?.click();
  return Boolean(target);
});
console.log("data tab:", clicked);
await new Promise((resolve) => setTimeout(resolve, 500));

const input = await page.$('input[type="file"][accept*=".md"]');
if (!input) {
  console.log("import input missing");
  await page.screenshot({ path: "shots/import-missing.png" });
  await browser.close();
  process.exit(1);
}

await input.uploadFile(file);
await new Promise((resolve) => setTimeout(resolve, 2500));

const url = page.url();
const info = await page.evaluate(() => ({
  blocks: document.querySelectorAll(".bn-block").length,
  hasHeading: document.body.innerText.includes("导入测试"),
  hasBold: document.body.innerText.includes("粗体"),
  hasQuote: document.body.innerText.includes("这是一段引用"),
  hasCode: document.body.innerText.includes("const answer = 42"),
  hasTable: Boolean(document.querySelector('[data-content-type="table"]')),
}));
console.log(JSON.stringify({ url, ...info }));
await page.screenshot({ path: "shots/import-result.png" });
await browser.close();
