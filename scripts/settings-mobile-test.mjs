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
await page.evaluate(() =>
  document.querySelector('button[aria-label="打开导航"]')?.click(),
);
await new Promise((r) => setTimeout(r, 500));
const gear = await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button[title="设置"]')];
  const visible = buttons.find((button) => {
    const rect = button.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.right <= window.innerWidth;
  });
  if (!visible) return null;
  const rect = visible.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
});
console.log("gear", gear);
if (gear) await page.mouse.click(gear.x, gear.y);
await new Promise((r) => setTimeout(r, 800));
console.log(
  await page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const settings = dialogs.find((dialog) => dialog.textContent?.includes("偏好"));
    return {
      dialogs: dialogs.length,
      settings: Boolean(settings),
      select: Boolean(settings?.querySelector("select")),
      width: settings ? Math.round(settings.getBoundingClientRect().width) : 0,
    };
  }),
);
await page.screenshot({ path: "shots/settings-mobile.png" });
await browser.close();
