import puppeteer from "puppeteer-core";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const base = "http://localhost:3210";
const manifest = await fetch(`${base}/manifest.webmanifest`);
const manifestData = await manifest.json();
console.log("manifest", manifest.status, manifestData.name, manifestData.icons.length);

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
await page.goto(base, { waitUntil: "networkidle0" });
const sw = await page.evaluate(async () => {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.ready;
  return {
    active: Boolean(registration.active),
    scope: registration.scope,
    controller: Boolean(navigator.serviceWorker.controller),
  };
});
console.log("serviceWorker", sw);
await page.evaluate(() =>
  document.querySelector('button[title="设置"]')?.click(),
);
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "关于拾光")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/pwa-settings.png" });
await page.setOfflineMode(true);
await page.reload({ waitUntil: "domcontentloaded" }).catch(() => undefined);
await new Promise((r) => setTimeout(r, 1000));
console.log(
  "offlineHome",
  await page.evaluate(() => ({
    home: document.body.innerText.includes("写点什么"),
    url: location.href,
  })),
);
await browser.close();
