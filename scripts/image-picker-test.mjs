import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((p) => p.title === "哈哈") ?? pages.pages[0];

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

await page.click(".ProseMirror");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 500));
const items = await page.evaluate(() =>
  [...document.querySelectorAll('[class*="slash"], .lm-slash-item, [role="option"]')]
    .map((node) => node.textContent)
    .filter(Boolean)
    .slice(0, 8),
);
console.log("slash items:", JSON.stringify(items));
await page.evaluate(() => {
  const node = [...document.querySelectorAll('[role="option"], button, div')].find(
    (el) => el.textContent?.trim() === "图片",
  );
  node?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 600));
const dialog = await page.evaluate(() => {
  const d = document.querySelector('[role="dialog"]');
  if (!d) return null;
  return {
    tabs: [...d.querySelectorAll("button")]
      .map((b) => b.textContent.trim())
      .filter((t) => ["上传", "图库"].includes(t)),
    thumbs: d.querySelectorAll(".grid button").length,
  };
});
console.log("image dialog:", JSON.stringify(dialog));
await page.screenshot({ path: "shots/image-picker.png" });
await browser.close();
