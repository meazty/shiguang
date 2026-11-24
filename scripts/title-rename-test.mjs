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

const title = await page.$(".page-title");
const box = await title.boundingBox();
await page.mouse.move(box.x + 30, box.y + 10);
await new Promise((r) => setTimeout(r, 300));

const header = await page.evaluate(() => {
  const row = document.querySelector(".group\\/head > div.h-7");
  const titleEl = document.querySelector(".page-title");
  const icons = [...row.querySelectorAll("svg")].map((svg) =>
    Math.round(svg.getBoundingClientRect().width),
  );
  const rowRect = row.getBoundingClientRect();
  const titleRect = titleEl.getBoundingClientRect();
  return {
    iconSizes: icons,
    gap: Math.round(titleRect.top - rowRect.bottom),
    titleTop: Math.round(titleRect.top),
  };
});
console.log("header:", JSON.stringify(header));

/* sidebar rename */
await page.evaluate(() => {
  const row = [...document.querySelectorAll("nav a[href^='/p/']")].find((a) =>
    a.textContent?.includes("哈哈"),
  )?.parentElement;
  row?.querySelector('[aria-label="页面更多"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll(".page-row-menu button")]
    .find((b) => b.textContent?.includes("重命名"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));

const rename = await page.evaluate(() => {
  const input = document.querySelector(".lm-field.is-open");
  if (!input) return null;
  const style = getComputedStyle(input);
  return {
    radius: style.borderRadius,
    border: style.borderColor,
    shadow: style.boxShadow,
    height: Math.round(input.getBoundingClientRect().height),
  };
});
console.log("rename input:", JSON.stringify(rename));
await page.screenshot({ path: "shots/title-spacing-rename.png" });
await browser.close();
