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
const created = await fetch(`${base}/api/pages`, {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({ title: "离线附件测试" }),
});
const { page: createdPage } = await created.json();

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
await page.goto(`${base}/p/${createdPage.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.setOfflineMode(true);
const imageInput = await page.$(
  'input[accept="image/png,image/jpeg,image/webp,image/gif,image/avif"]',
);
await imageInput.uploadFile(
  path.join(process.env.LOCALAPPDATA, "Shiguang", "uploads", "283f4145-217a-41da-9b97-59c545f8db72.jpg"),
);
await new Promise((r) => setTimeout(r, 1200));
console.log(
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("shiguang-offline-assets", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = await new Promise((resolve) => {
      const request = db
        .transaction("pending", "readonly")
        .objectStore("pending")
        .count();
      request.onsuccess = () => resolve(request.result);
    });
    return {
      pending: count,
      images: [...document.querySelectorAll(".bn-visual-media")].map((img) =>
        img.getAttribute("src")?.slice(0, 24),
      ),
      toast: [...document.querySelectorAll("div")].find((element) =>
        element.textContent?.includes("已离线保存"),
      )?.textContent,
    };
  }),
);
await page.screenshot({ path: "shots/offline-asset.png" });
await page.setOfflineMode(false);
await new Promise((r) => setTimeout(r, 2200));
const doc = await fetch(`${base}/api/pages/${createdPage.id}/doc`, {
  headers: { cookie },
});
const docData = await doc.json();
console.log("serverHasUpload", docData.doc?.includes("/api/files/"));
await browser.close();
await fetch(`${base}/api/pages/${createdPage.id}`, {
  method: "DELETE",
  headers: { cookie },
});
console.log("cleaned");
