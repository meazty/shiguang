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
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const nav = document.querySelector("nav.overflow-y-auto");
    const content = document.querySelector(".app-content");
    return {
      navBar: getComputedStyle(nav, "::-webkit-scrollbar").width,
      navTrack: getComputedStyle(nav, "::-webkit-scrollbar-track").backgroundColor,
      navButton: getComputedStyle(nav, "::-webkit-scrollbar-button").display,
      contentBar: getComputedStyle(content, "::-webkit-scrollbar").width,
    };
  }),
);
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 600));
console.log(
  await page.evaluate(() => {
    const input = document.querySelector('input[placeholder="搜索设置"]');
    const wrapper = input?.parentElement;
    return {
      inputShadow: input ? getComputedStyle(input).boxShadow : null,
      wrapperShadow: wrapper ? getComputedStyle(wrapper).boxShadow : null,
      wrapperBorder: wrapper ? getComputedStyle(wrapper).borderColor : null,
    };
  }),
);
await page.screenshot({ path: "shots/settings-focus-clean.png" });
await browser.close();
