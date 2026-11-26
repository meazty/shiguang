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
const cookie = `sg_session=${expires}.${signature}`;
const base = "http://localhost:3210";
const before = await fetch(`${base}/api/sync/status`, { headers: { cookie } }).then(
  (response) => response.json(),
);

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
await page.setRequestInterception(true);
page.on("request", (request) => {
  if (request.url().endsWith("/api/sync/run")) {
    setTimeout(() => request.continue(), 1800);
  } else {
    request.continue();
  }
});
await page.goto(base, { waitUntil: "networkidle0" });
let seen = false;
for (let attempt = 0; attempt < 40; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const text = await page.evaluate(() => document.body.innerText);
  if (text.includes("正在同步")) {
    seen = true;
    await page.screenshot({ path: "shots/auto-sync.png" });
    break;
  }
}
await new Promise((resolve) => setTimeout(resolve, 2500));
const after = await fetch(`${base}/api/sync/status`, { headers: { cookie } }).then(
  (response) => response.json(),
);
console.log({
  seenToast: seen,
  before: before.last?.finishedAt,
  after: after.last?.finishedAt,
  changed: before.last?.finishedAt !== after.last?.finishedAt,
  report: after.last && {
    pushed: after.last.pushed,
    pulled: after.last.pulled,
    skipped: after.last.skipped,
  },
});
await browser.close();
