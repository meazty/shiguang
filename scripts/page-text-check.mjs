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
await new Promise((r) => setTimeout(r, 1000));
console.log(
  JSON.stringify(
    await page.evaluate(() => {
      const editor = document.querySelector(".ProseMirror");
      return editor
        ? [...editor.children].map((child) => child.textContent)
        : null;
    }),
  ),
);
await browser.close();
