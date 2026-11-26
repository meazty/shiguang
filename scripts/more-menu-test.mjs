import puppeteer from "puppeteer-core";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db"),
);
const auth = JSON.parse(
  db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
);
const expires = Date.now() + 3_600_000;
const signature = crypto
  .createHmac("sha256", auth.secret)
  .update(`v1:${expires}`)
  .digest("hex");

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setCookie({
  name: "sg_session",
  value: `${expires}.${signature}`,
  domain: "localhost",
  path: "/",
});
await page.setViewport({ width: 1440, height: 924, deviceScaleFactor: 2 });
await page.goto(
  "http://localhost:3210/p/4badc096-c493-403c-9b02-e8f88b87e12a",
  { waitUntil: "networkidle0" },
);
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  document.querySelector('button[title="更多"]')?.click();
});
await new Promise((r) => setTimeout(r, 350));
console.log(
  "open",
  await page.evaluate(() => ({
    menu: Boolean(
      [...document.querySelectorAll(".lm-popover")].find((node) =>
        node.textContent?.includes("版本历史"),
      ),
    ),
    outlineZ: getComputedStyle(
      document.querySelector(".page-outline") ??
        document.querySelector('[class*="outline"]') ??
        document.body,
    ).zIndex,
  })),
);
await page.screenshot({ path: "shots/more-menu-layer.png" });
await page.mouse.click(500, 500);
await new Promise((r) => setTimeout(r, 250));
console.log(
  "outsideClosed",
  await page.evaluate(
    () => !document.body.innerText.includes("版本历史"),
  ),
);
await page.evaluate(() => {
  document.querySelector('button[title="更多"]')?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 200));
console.log(
  "escapeClosed",
  await page.evaluate(
    () => !document.body.innerText.includes("版本历史"),
  ),
);
const icon = await page.evaluate(() => {
  const button = document.querySelector('button[aria-label="隐藏侧边栏"]');
  const svg = button?.querySelector("svg");
  return svg ? { width: svg.clientWidth, height: svg.clientHeight } : null;
});
console.log("icon", icon);
await browser.close();
