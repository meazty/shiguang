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
await page.goto("http://localhost:3210/tags", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  document
    .querySelector('[role="checkbox"][aria-label="全选当前列表"]')
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
const afterAll = await page.evaluate(() => ({
  selected: document.body.innerText.match(/已选 \d+ 个标签/)?.[0],
  checked: [...document.querySelectorAll('[role="checkbox"]')].filter(
    (item) => item.getAttribute("aria-checked") === "true",
  ).length,
  mixed: [...document.querySelectorAll('[role="checkbox"]')].filter(
    (item) => item.getAttribute("aria-checked") === "mixed",
  ).length,
}));
await page.evaluate(() => {
  const row = [...document.querySelectorAll("div.border-b")].find(
    (element) => element.querySelector('[role="checkbox"]'),
  );
  row
    ?.querySelector('[role="checkbox"]')
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
const afterOne = await page.evaluate(() => ({
  selected: document.body.innerText.match(/已选 \d+ 个标签/)?.[0],
  mixed: [...document.querySelectorAll('[role="checkbox"]')].filter(
    (item) => item.getAttribute("aria-checked") === "mixed",
  ).length,
}));
await page.screenshot({ path: "shots/tags-select-all.png" });
console.log({ afterAll, afterOne });
await browser.close();
