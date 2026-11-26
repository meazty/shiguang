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
await new Promise((r) => setTimeout(r, 900));
console.log(
  "cached",
  await page.evaluate(() => {
    const cache = JSON.parse(localStorage.getItem("lumen:offline-search") || "[]");
    return cache.map((item) => ({
      title: item.page.title,
      hasText: item.text.includes("hello"),
    }));
  }),
);
await page.setOfflineMode(true);
await page.keyboard.down("Control");
await page.keyboard.press("k");
await page.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.type("hello");
await new Promise((r) => setTimeout(r, 600));
console.log(
  await page.evaluate(() => ({
    offlineHint: document.body.innerText.includes("离线缓存"),
    result: document.body.innerText.includes("2026-11-25"),
  })),
);
await page.screenshot({ path: "shots/offline-search.png" });
await browser.close();
