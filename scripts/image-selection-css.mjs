import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
await page.goto(`${base}/p/1ee89246-7ec1-4738-9e7c-f00171b08434`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1500));
const image = await page.$('[data-content-type="image"]');
if (image) await image.click();
await new Promise((r) => setTimeout(r, 400));
console.log(
  await page.evaluate(() => {
    const root = document.querySelector('[data-content-type="image"]');
    if (!root) return null;
    return [...root.querySelectorAll("*"), ...(root.parentElement?.parentElement?.querySelectorAll("*") ?? [])]
      .map((el) => {
        const s = getComputedStyle(el);
        if (
          s.boxShadow !== "none" ||
          s.outlineStyle !== "none" ||
          s.borderWidth !== "0px" ||
          s.borderRadius !== "0px"
        ) {
          return {
            tag: el.tagName,
            cls: String(el.className).slice(0, 70),
            boxShadow: s.boxShadow,
            outline: s.outline,
            border: s.border,
            radius: s.borderRadius,
            bg: s.backgroundColor,
          };
        }
        return null;
      })
      .filter(Boolean)
      .slice(0, 20);
  }),
);
await browser.close();
