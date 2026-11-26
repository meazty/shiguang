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
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const headers = [...document.querySelectorAll(".grid.grid-cols-7")][0];
    const cells = [...document.querySelectorAll(".grid.grid-cols-7")][1];
    const headerCenters = [...(headers?.children ?? [])].map((el) => {
      const r = el.getBoundingClientRect();
      return Math.round(r.left + r.width / 2);
    });
    const cellCenters = [...(cells?.children ?? [])]
      .filter((el) => el.textContent?.trim())
      .slice(0, 7)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return Math.round(r.left + r.width / 2);
      });
    const empty = [...(cells?.children ?? [])].find(
      (el) => el.textContent?.trim() === "2",
    );
    return {
      headerCenters,
      cellCenters,
      emptyClass: empty?.className,
      emptyBg: empty ? getComputedStyle(empty).backgroundColor : null,
      emptyBorder: empty ? getComputedStyle(empty).borderColor : null,
    };
  }),
);
await page.screenshot({ path: "shots/diary-calendar.png" });
await browser.close();
