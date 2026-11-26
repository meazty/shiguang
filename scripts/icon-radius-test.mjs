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
await page.goto(
  "http://localhost:3210/p/4badc096-c493-403c-9b02-e8f88b87e12a",
  { waitUntil: "networkidle0" },
);
await page.evaluate(() => {
  localStorage.setItem(
    "lumen-settings",
    JSON.stringify({
      theme: "light",
      radiusControl: "large",
      radiusCard: "large",
      radiusPopover: "large",
      radiusModal: "large",
    }),
  );
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
console.log(
  await page.evaluate(() => {
    const headerButtons = [...document.querySelectorAll(".page-topbar button")];
    const more = headerButtons.at(-1);
    const sidebar = document.querySelector(
      ".sidebar-shell nav button",
    );
    const radius = (el) => (el ? getComputedStyle(el).borderRadius : null);
    return {
      more: radius(more),
      star: radius(headerButtons[0]),
      sidebar: radius(sidebar),
      variable: getComputedStyle(document.documentElement).getPropertyValue(
        "--lm-radius-control",
      ),
    };
  }),
);
await page.hover('.page-topbar button[title="更多"]');
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/icon-radius.png" });
await browser.close();
