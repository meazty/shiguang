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
await new Promise((r) => setTimeout(r, 600));
await page.setOfflineMode(true);
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "新建页面")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent?.includes("空白页面"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  "queued",
  await page.evaluate(
    () => JSON.parse(localStorage.getItem("lumen:offline-outbox") || "{}").pages,
  ),
);
await page.setOfflineMode(false);
await new Promise((r) => setTimeout(r, 2000));
const pages = await fetch("http://localhost:3210/api/pages", {
  headers: { cookie },
});
const data = await pages.json();
const created = data.pages.find((p) => p.title === "空白页面");
console.log("created", Boolean(created));
if (created) {
  await fetch(`http://localhost:3210/api/pages/${created.id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
await browser.close();
