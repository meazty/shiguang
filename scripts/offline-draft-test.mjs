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
  body: JSON.stringify({
    title: "离线编辑测试",
    doc: [
      {
        id: "offline-b1",
        type: "paragraph",
        content: [{ type: "text", text: "离线测试原文", styles: {} }],
        children: [],
      },
    ],
  }),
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
await page.click(".bn-editor");
await page.keyboard.press("End");
await page.keyboard.type(" 离线新增");
await new Promise((r) => setTimeout(r, 1400));
console.log(
  "offline",
  await page.evaluate(() => ({
    status: [...document.querySelectorAll("span")].find((span) =>
      span.textContent?.includes("待同步"),
    )?.textContent,
    drafts: JSON.parse(
      localStorage.getItem("lumen:offline-drafts") || "{}",
    ),
  })),
);
await page.screenshot({ path: "shots/offline-draft.png" });
await page.setOfflineMode(false);
await new Promise((r) => setTimeout(r, 1800));
const doc = await fetch(`${base}/api/pages/${createdPage.id}/doc`, {
  headers: { cookie },
});
const docData = await doc.json();
console.log("synced", docData.doc?.includes("离线新增"));
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/home-tabs-new.png" });
await browser.close();
await fetch(`${base}/api/pages/${createdPage.id}`, {
  method: "DELETE",
  headers: { cookie },
});
console.log("cleaned");
