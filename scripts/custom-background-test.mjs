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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "偏好")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  const row = [...(dialog?.querySelectorAll("div") ?? [])].find((element) =>
    element.textContent?.trim().startsWith("背景图片、视频"),
  );
  row?.querySelector("button")?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "渐变")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const input = document.querySelector(".lm-range");
  if (input) {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set;
    setter.call(input, "48");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
});
await new Promise((r) => setTimeout(r, 300));
console.log(
  await page.evaluate(() => {
    const layer = document.querySelector(".app-custom-background");
    const gradient = layer?.querySelector(":scope > div > div");
    return {
      backgroundType: localStorage.getItem("lumen-settings")
        ? JSON.parse(localStorage.getItem("lumen-settings")).backgroundType
        : null,
      opacity: layer ? getComputedStyle(layer).opacity : null,
      gradient: gradient ? getComputedStyle(gradient).backgroundImage : null,
    };
  }),
);
console.log(
  "DEBUG",
  await page.evaluate(() => {
    const layer = document.querySelector(".app-custom-background");
    const top = document.elementFromPoint(720, 450);
    const main = document.querySelector(".app-main");
    const content = document.querySelector(".app-content");
    return {
      layerRect: layer ? layer.getBoundingClientRect().toJSON() : null,
      layerZ: layer ? getComputedStyle(layer).zIndex : null,
      layerPosition: layer ? getComputedStyle(layer).position : null,
      topClass: top?.className,
      topBg: top ? getComputedStyle(top).backgroundColor : null,
      mainBg: main ? getComputedStyle(main).backgroundColor : null,
      contentBg: content ? getComputedStyle(content).backgroundColor : null,
      rootBg: getComputedStyle(document.querySelector(".app-root")).backgroundColor,
    };
  }),
);
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/custom-background.png" });
await browser.close();
