import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.keyboard.down("Control");
await page.keyboard.down("Shift");
await page.keyboard.press("K");
await page.keyboard.up("Shift");
await page.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return {
      open: Boolean(dialog?.textContent?.includes("快速收集")),
      placeholder: dialog?.querySelector("textarea")?.getAttribute("placeholder"),
    };
  }),
);
await page.screenshot({ path: "shots/quick-capture.png" });
await browser.close();
