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

for (const [name, url] of [
  ["home", "http://localhost:3210/"],
  ["inbox", "http://localhost:3210/inbox"],
  ["page", "http://localhost:3210/p/4badc096-c493-403c-9b02-e8f88b87e12a"],
]) {
  await page.goto(url, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 700));
  console.log(
    name,
    await page.evaluate(() => {
      const button = document.querySelector(".app-sidebar-toggle");
      const main = document.querySelector(".app-main");
      const b = button?.getBoundingClientRect();
      const m = main?.getBoundingClientRect();
      return {
        button: b ? { x: Math.round(b.x), y: Math.round(b.y) } : null,
        mainX: m ? Math.round(m.x) : null,
      };
    }),
  );
  await page.screenshot({ path: `shots/sidebar-${name}-global.png` });
}

await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() =>
  document.querySelector('button[aria-label="隐藏侧边栏"]')?.click(),
);
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/sidebar-home-hidden-global.png" });
console.log(
  "hidden",
  await page.evaluate(() => {
    const button = document.querySelector(".app-sidebar-toggle");
    const b = button?.getBoundingClientRect();
    return {
      button: b ? { x: Math.round(b.x), y: Math.round(b.y) } : null,
      sidebar: document.querySelector(".sidebar-shell")?.getBoundingClientRect()
        .width,
    };
  }),
);
await browser.close();
