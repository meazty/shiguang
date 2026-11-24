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
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 1300));

const block = await page.$('[data-content-type="codeBlock"]');
const box = await block.boundingBox();
await page.mouse.move(box.x + 120, box.y + 30);
await new Promise((resolve) => setTimeout(resolve, 700));

const info = await page.evaluate(() => {
  const head = document.querySelector(".lm-code-head");
  const tools = document.querySelector(".lm-code-tools");
  const label = document.querySelector(".lm-code-lang");
  const code = document.querySelector('[data-content-type="codeBlock"]');
  if (!head || !tools || !label || !code) return null;
  const rect = (element) => {
    const r = element.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) };
  };
  return {
    block: rect(code),
    head: rect(head),
    tools: rect(tools),
    label: rect(label),
    gapBetweenToolsAndLabel: Math.round(label.getBoundingClientRect().left - tools.getBoundingClientRect().right),
    rightInset: Math.round(code.getBoundingClientRect().right - label.getBoundingClientRect().right),
  };
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: "shots/code-head.png" });
await browser.close();
