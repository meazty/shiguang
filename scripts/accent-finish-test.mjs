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
console.log(
  "initial",
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((item) =>
      item.className.includes("bg-accent"),
    );
    return {
      finish: document.documentElement.dataset.accentFinish,
      accentCount: 0,
      backgroundImage: button ? getComputedStyle(button).backgroundImage : null,
      background: button ? getComputedStyle(button).backgroundColor : null,
    };
  }),
);
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "偏好")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "settings",
  await page.evaluate(() => ({
    accents: document.querySelectorAll('[aria-label^="强调色"]').length,
    finishRow: document.body.innerText.includes("强调质感"),
  })),
);
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  const row = [...(dialog?.querySelectorAll("div") ?? [])].find((element) =>
    element.textContent?.trim().startsWith("强调质感"),
  );
  row?.querySelector("button")?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "玻璃")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log(
  "glass",
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((item) =>
      item.className.includes("bg-accent"),
    );
    return {
      finish: document.documentElement.dataset.accentFinish,
      backgroundImage: button ? getComputedStyle(button).backgroundImage : null,
      background: button ? getComputedStyle(button).backgroundColor : null,
      backdrop: button ? getComputedStyle(button).backdropFilter : null,
    };
  }),
);
await page.screenshot({ path: "shots/accent-finish.png" });
await browser.close();
