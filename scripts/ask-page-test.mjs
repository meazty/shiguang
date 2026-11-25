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
await new Promise((r) => setTimeout(r, 900));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.getAttribute("title") === "问这篇")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
const textarea = await page.$('[role="dialog"] textarea');
if (textarea) {
  await textarea.type("用一句话总结这篇页面。");
  await page.keyboard.press("Enter");
}
await new Promise((r) => setTimeout(r, 12000));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return {
      title: dialog?.querySelector("h2")?.textContent,
      text: dialog?.innerText.slice(0, 500),
    };
  }),
);
await page.screenshot({ path: "shots/ask-page.png" });
await browser.close();
