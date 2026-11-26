import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/66f40301-17f7-437f-8ec9-dfa032a4596a", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.getAttribute("title") === "问这篇")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent?.trim() === "全部笔记")
    ?.click();
});
const textarea = await page.$('[role="dialog"] textarea');
if (textarea) {
  await textarea.type("我的笔记主要有哪些页面？请标注来源。");
  await page.keyboard.press("Enter");
}
await new Promise((r) => setTimeout(r, 15000));
const citation = await page.evaluateHandle(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  return dialog?.querySelector("span.group.relative.inline-block a");
});
const element = citation.asElement();
if (element) {
  await element.hover();
  await new Promise((r) => setTimeout(r, 500));
}
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    const tooltip = dialog?.querySelector(
      "span.group.relative.inline-block .lm-popover",
    );
    return {
      tooltip: tooltip?.textContent?.trim().slice(0, 220),
      visible: tooltip ? getComputedStyle(tooltip).display : null,
    };
  }),
);
await page.screenshot({ path: "shots/ai-citation-preview.png" });
await browser.close();
