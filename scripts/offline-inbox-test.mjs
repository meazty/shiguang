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
await page.goto(`${base}/inbox`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
await page.setOfflineMode(true);
await page.type("textarea", "离线收集测试条目");
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "收集")
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
console.log(
  "offline",
  await page.evaluate(() => ({
    pending: document.body.innerText.includes("待同步"),
    outbox: JSON.parse(
      localStorage.getItem("lumen:offline-outbox") || "{}",
    ).inbox,
  })),
);
await page.screenshot({ path: "shots/offline-inbox.png" });
await page.setOfflineMode(false);
await new Promise((r) => setTimeout(r, 1600));
const inbox = await fetch(`${base}/api/inbox`, {
  headers: { cookie },
});
const data = await inbox.json();
const created = data.items?.find((item) =>
  item.content.includes("离线收集测试条目"),
);
console.log("synced", Boolean(created));
if (created) {
  await fetch(`${base}/api/inbox/${created.id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
await browser.close();
console.log("cleaned");
