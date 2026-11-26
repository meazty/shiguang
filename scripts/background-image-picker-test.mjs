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
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "偏好")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const row = [...document.querySelectorAll("div")].find((element) =>
    element.textContent?.trim().startsWith("背景图片、视频"),
  );
  row?.querySelector("button")?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "背景图片")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "选择图片")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => {
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const picker = dialogs.at(-1);
    return {
      tabs: [...(picker?.querySelectorAll("button") ?? [])]
        .map((button) => button.textContent?.trim())
        .filter((text) => ["画廊", "图库", "上传", "链接", "清除"].includes(text)),
      hasGalleryTab: picker?.innerText.includes("画廊"),
    };
  }),
);
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "链接")
    ?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.type(
  'input[placeholder="粘贴图片链接…"]',
  "/api/files/s3/shiguang/uploads/e21bdd67-7947-4db7-a7ae-954d3e71c743.jpg",
);
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "提交")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const layer = document.querySelector(".app-custom-background");
    return {
      image: layer?.querySelector("img")?.getAttribute("src"),
      backgroundType: JSON.parse(localStorage.getItem("lumen-settings") || "{}")
        .backgroundType,
    };
  }),
);
await page.screenshot({ path: "shots/background-image-picker.png" });
await browser.close();
