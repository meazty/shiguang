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
    title: "P5 全文索引测试",
    doc: [
      {
        id: crypto.randomUUID(),
        type: "paragraph",
        props: {
          textColor: "default",
          backgroundColor: "default",
          textAlignment: "left",
        },
        content: [
          {
            type: "text",
            text: "这是一段没有被打开过的正文，包含独特关键词紫罗兰。",
            styles: {},
          },
        ],
        children: [],
      },
    ],
  }),
});
const pageInfo = (await created.json()).page;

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
await page.goto(base, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1800));
const index = await page.evaluate(
  () =>
    new Promise((resolve) => {
      const request = indexedDB.open("shiguang-offline-search", 2);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("pages", "readonly");
        const count = tx.objectStore("pages").count();
        count.onsuccess = () => resolve(count.result);
        count.onerror = () => resolve(-1);
      };
      request.onerror = () => resolve(-1);
    }),
);
await page.setOfflineMode(true);
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find(
      (button) =>
        button.querySelector("span")?.textContent?.trim() === "搜索",
    )
    ?.click();
});
await page.waitForSelector(
  'input[placeholder="搜索页面，或输入标题新建…"]',
);
await page.type(
  'input[placeholder="搜索页面，或输入标题新建…"]',
  "紫罗兰",
);
await new Promise((r) => setTimeout(r, 700));
const result = await page.evaluate(() => {
  const input = document.querySelector(
    'input[placeholder="搜索页面，或输入标题新建…"]',
  );
  const panel = input?.closest(".surface");
  return {
    found: panel?.innerText.includes("P5 全文索引测试") ?? false,
    hint: panel?.innerText.includes("离线索引") ?? false,
  };
});
await page.screenshot({ path: "shots/offline-index.png" });
console.log({ indexCount: index, ...result });
if (!result.found || !result.hint) throw new Error("offline index search failed");
await browser.close();
await fetch(`${base}/api/pages/${pageInfo.id}`, {
  method: "DELETE",
  headers: { cookie },
});
console.log("cleaned");
