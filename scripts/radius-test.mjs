import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.evaluateOnNewDocument(() => {
  localStorage.setItem(
    "lumen-settings",
    JSON.stringify({
      radiusControl: "none",
      radiusCard: "large",
      radiusPopover: "small",
      radiusModal: "large",
    }),
  );
});
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 800));

await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 600));
const inside = await page.evaluate(() => {
  const dialog = document.querySelector('.surface[role="dialog"]');
  const field = dialog?.querySelector("input.lm-field, input");
  const callout = document.querySelector(".lm-callout");
  return {
    dialog: dialog ? getComputedStyle(dialog).borderRadius : null,
    field: field ? getComputedStyle(field).borderRadius : null,
    card: callout ? getComputedStyle(callout).borderRadius : null,
  };
});
console.log("inside:", JSON.stringify(inside));
await page.screenshot({ path: "shots/radius-categories.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const button = [...document.querySelectorAll("aside button")].find((b) =>
    b.textContent?.includes("拾光"),
  );
  button?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "popover:",
  await page.evaluate(() => {
    const popover = document.querySelector(".lm-popover");
    return popover ? getComputedStyle(popover).borderRadius : null;
  }),
);
await browser.close();
