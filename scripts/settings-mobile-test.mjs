import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: "shots/home-mobile-tabs.png" });
await page.evaluate(() =>
  document.querySelector('button[aria-label="打开导航"]')?.click(),
);
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find(
      (button) =>
        button.getAttribute("title") === "设置" ||
        button.getAttribute("aria-label") === "设置",
    )
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return {
      open: Boolean(dialog),
      select: Boolean(dialog?.querySelector("select")),
      nav: dialog?.querySelector("aside")
        ? getComputedStyle(dialog.querySelector("aside")).display
        : null,
      width: dialog?.getBoundingClientRect().width,
    };
  }),
);
await page.screenshot({ path: "shots/settings-mobile.png" });
await browser.close();
