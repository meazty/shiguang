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
await page.goto("http://localhost:3210/diary?month=2026-11", {
  waitUntil: "networkidle0",
});
await page.evaluate(() => {
  localStorage.setItem("lumen-settings", JSON.stringify({ radiusControl: "large" }));
});
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const cell = document.querySelector(".grid.grid-cols-7 a");
    const nav = document.querySelector(".grid.grid-cols-7")?.previousElementSibling;
    const headerButton = document.querySelector(".page-topbar button");
    return {
      token: getComputedStyle(document.documentElement).getPropertyValue(
        "--lm-radius-control",
      ),
      cell: cell ? getComputedStyle(cell).borderRadius : null,
      navGroup: nav ? getComputedStyle(nav).borderRadius : null,
      headerButton: headerButton
        ? getComputedStyle(headerButton).borderRadius
        : null,
    };
  }),
);
await page.screenshot({ path: "shots/calendar-radius.png" });
await browser.close();
