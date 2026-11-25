import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/p/4169ba58-2395-49f1-b447-e0da621dc1cb", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.getAttribute("title") === "历史版本")
    ?.click();
});
await new Promise((r) => setTimeout(r, 900));
const second = await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  const buttons = [...(dialog?.querySelectorAll("button") ?? [])].filter(
    (button) => button.textContent?.match(/\d{4}年/),
  );
  return { count: buttons.length, text: dialog?.innerText.slice(0, 500) };
});
console.log(second);
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .filter((button) => button.textContent?.match(/\d{4}年/))
    .at(1)
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return dialog?.innerText.slice(0, 700);
  }),
);
await page.screenshot({ path: "shots/version-preview.png" });
await browser.close();
