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
  "http://localhost:3210/p/15908833-37e9-4daf-af0b-a11e0b90daa9",
  { waitUntil: "networkidle0" },
);
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => {
  document.querySelector('button[title="更多"]')?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  const item = [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].find(
    (element) => element.textContent?.trim() === "多选页面",
  );
  item?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  const row = [...document.querySelectorAll(".sidebar-row")].find((element) =>
    element.textContent?.includes("haha"),
  );
  row?.querySelector('[role="checkbox"]')?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/bulk-select-export.png" });
await browser.close();
console.log("done");
