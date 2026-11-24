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
await new Promise((resolve) => setTimeout(resolve, 1400));

const block = await page.$('[data-content-type="codeBlock"]');
const box = await block.boundingBox();
await page.mouse.move(box.x + 120, box.y + 40);
await new Promise((resolve) => setTimeout(resolve, 500));

await page.evaluate(() => {
  document.querySelector(".lm-code-tools")?.setAttribute("data-mark", "kept");
});
const toolbar = await page.$(".lm-code-tools");
const tbox = await toolbar.boundingBox();
await page.mouse.move(tbox.x + tbox.width / 2, tbox.y + tbox.height / 2, { steps: 12 });
await new Promise((resolve) => setTimeout(resolve, 900));

const stable = await page.evaluate(() => ({
  tools: document.querySelectorAll(".lm-code-tools").length,
  marked: document.querySelector('.lm-code-tools[data-mark="kept"]') !== null,
  wrapAttr: document.documentElement.hasAttribute("data-code-wrap"),
}));
console.log("hover stable:", JSON.stringify(stable));

await page.click(".lm-code-tool"); // 换行
await new Promise((resolve) => setTimeout(resolve, 400));
const wrapped = await page.evaluate(() => document.documentElement.hasAttribute("data-code-wrap"));
console.log("wrap on:", wrapped);
await page.screenshot({ path: "shots/code-toolbar.png" });

await page.click(".lm-code-tool");
await new Promise((resolve) => setTimeout(resolve, 300));
console.log("wrap off:", await page.evaluate(() => !document.documentElement.hasAttribute("data-code-wrap")));
await browser.close();
