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

const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((item) => item.title.includes("安放")) ?? pages.pages[0];
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 1500));

/* cover + icon */
const cover = await page.evaluate(() => {
  const el = document.querySelector('[style*="linear-gradient"]');
  const shell = document.querySelector(".page-shell");
  if (!el || !shell) return null;
  const rect = el.getBoundingClientRect();
  const shellRect = shell.getBoundingClientRect();
  return {
    coverWidth: Math.round(rect.width),
    shellWidth: Math.round(shellRect.width),
    coverTop: Math.round(rect.top),
    shellTop: Math.round(shellRect.top),
  };
});
console.log("cover", JSON.stringify(cover));

/* code block hover */
const code = await page.$('[data-content-type="codeBlock"]');
if (code) {
  const box = await code.boundingBox();
  await page.mouse.move(box.x + 120, box.y + 30);
  await new Promise((resolve) => setTimeout(resolve, 700));
}
const codeInfo = await page.evaluate(() => {
  const gutter = document.querySelector(".lm-code-gutter");
  const tools = document.querySelector(".lm-code-tools");
  return {
    gutterNumbers: gutter ? gutter.children.length : 0,
    tools: tools ? Array.from(tools.querySelectorAll("button")).map((b) => b.textContent?.trim()) : [],
    numbered: Boolean(document.querySelector(".lm-code-numbered")),
  };
});
console.log("code", JSON.stringify(codeInfo));
await page.screenshot({ path: "shots/editor-polish.png" });
await browser.close();
