import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.goto("http://localhost:3210/p/c192b37a-beda-4ab1-94ae-6739ef810291", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
const blocks = await page.$$(".ProseMirror > *");
const last = blocks[blocks.length - 1];
await last.click();
await page.keyboard.press("End");
await page.keyboard.down("Shift");
await page.keyboard.press("Home");
await page.keyboard.up("Shift");
await page.keyboard.press("Backspace");
await new Promise((r) => setTimeout(r, 1200));
console.log(
  JSON.stringify(
    await page.evaluate(() => {
      const editor = document.querySelector(".ProseMirror");
      return editor ? [...editor.children].map((c) => c.textContent).slice(-2) : null;
    }),
  ),
);
await browser.close();
