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

async function createPage(title) {
  const response = await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ title }),
  });
  return (await response.json()).page;
}

const target = await createPage("多选拖拽目标");
const first = await createPage("多选拖拽A");
const second = await createPage("多选拖拽B");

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
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() =>
  document.querySelector('button[title="更多"]')?.click(),
);
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  const item = [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].find(
    (element) => element.textContent?.trim() === "多选页面",
  );
  item?.click();
});
await new Promise((r) => setTimeout(r, 300));
for (const id of [first.id, second.id]) {
  await page.evaluate((pageId) => {
    const row = document.querySelector(`[data-page-row="${pageId}"]`);
    row?.querySelector('[role="checkbox"]')?.click();
  }, id);
}
await new Promise((r) => setTimeout(r, 300));
await page.evaluate((sourceId) => {
  const source = document.querySelector(`[data-page-row="${sourceId}"]`);
  if (!source) return;
  const transfer = new DataTransfer();
  window.__dragTransfer = transfer;
  source.dispatchEvent(
    new DragEvent("dragstart", {
      bubbles: true,
      cancelable: true,
      dataTransfer: transfer,
    }),
  );
}, first.id);
await new Promise((r) => setTimeout(r, 250));
await page.evaluate((targetId) => {
  const targetRow = document.querySelector(`[data-page-row="${targetId}"]`);
  if (!targetRow) return;
  const rect = targetRow.getBoundingClientRect();
  window.__dragRect = { x: rect.left + 40, y: rect.top + rect.height / 2 };
  targetRow.dispatchEvent(
    new DragEvent("dragover", {
      bubbles: true,
      cancelable: true,
      dataTransfer: window.__dragTransfer,
      clientX: window.__dragRect.x,
      clientY: window.__dragRect.y,
    }),
  );
}, target.id);
await new Promise((r) => setTimeout(r, 250));
console.log(
  "state",
  await page.evaluate(() => ({
    dragging: document.querySelectorAll(".is-dragging").length,
    dropInside: document.querySelectorAll(".drop-inside").length,
  })),
);
await page.evaluate((targetId) => {
  const targetRow = document.querySelector(`[data-page-row="${targetId}"]`);
  if (!targetRow) return;
  targetRow.dispatchEvent(
    new DragEvent("drop", {
      bubbles: true,
      cancelable: true,
      dataTransfer: window.__dragTransfer,
      clientX: window.__dragRect.x,
      clientY: window.__dragRect.y,
    }),
  );
}, target.id);
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: "shots/multi-drag.png" });
const pages = await fetch(`${base}/api/pages`, { headers: { cookie } });
const data = await pages.json();
console.log(
  "parents",
  data.pages
    .filter((item) => [first.id, second.id].includes(item.id))
    .map((item) => ({ title: item.title, parentId: item.parentId })),
  "target",
  target.id,
);
await fetch(`${base}/api/pages/bulk`, {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({ ids: [target.id], action: "delete" }),
});
for (const id of [first.id, second.id]) {
  await fetch(`${base}/api/pages/${id}`, {
    method: "DELETE",
    headers: { cookie },
  });
}
await browser.close();
console.log("cleaned");
