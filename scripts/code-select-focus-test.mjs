import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
await page.evaluate(() => {
  document.querySelector('[data-content-type="codeBlock"]')?.scrollIntoView({
    block: "center",
  });
});
await new Promise((r) => setTimeout(r, 400));
await page.focus("select.lm-code-lang");
await new Promise((r) => setTimeout(r, 300));
console.log(
  await page.evaluate(() => {
    const el = document.querySelector("select.lm-code-lang");
    const s = getComputedStyle(el);
    return {
      outline: s.outline,
      border: s.border,
      shadow: s.boxShadow,
    };
  }),
);
await page.screenshot({ path: "shots/code-select-focus.png" });
await browser.close();
