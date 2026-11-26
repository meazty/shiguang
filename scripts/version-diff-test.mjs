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

async function api(pathname, init = {}) {
  const response = await fetch(`${base}${pathname}`, {
    ...init,
    headers: { "Content-Type": "application/json", cookie },
  });
  return response.json();
}

const created = await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({
    title: "版本对比测试",
    doc: [
      { id: "b1", type: "heading", props: { level: 1 }, content: [{ type: "text", text: "旧标题", styles: {} }], children: [] },
      { id: "b2", type: "paragraph", content: [{ type: "text", text: "保留的一行", styles: {} }], children: [] },
    ],
  }),
});
const pageId = created.page.id;
await api(`/api/pages/${pageId}/versions`, { method: "POST" });
await api(`/api/pages/${pageId}/doc`, {
  method: "PUT",
  body: JSON.stringify({
    doc: [
      { id: "b1", type: "heading", props: { level: 1 }, content: [{ type: "text", text: "新标题", styles: {} }], children: [] },
      { id: "b2", type: "paragraph", content: [{ type: "text", text: "保留的一行", styles: {} }], children: [] },
      { id: "b3", type: "paragraph", content: [{ type: "text", text: "新增的一行", styles: {} }], children: [] },
    ],
  }),
});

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
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => document.querySelector('button[title="更多"]')?.click());
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "版本历史")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "对比")
    ?.click();
});
await new Promise((r) => setTimeout(r, 800));
console.log(
  await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      text: dialog?.innerText.slice(0, 400),
      added: [...document.querySelectorAll('[role="dialog"] .text-accent')].some(
        (element) => element.textContent?.includes("新增的一行"),
      ),
      removed: [...document.querySelectorAll('[role="dialog"] .text-danger')].some(
        (element) => element.textContent?.includes("旧标题"),
      ),
    };
  }),
);
await page.screenshot({ path: "shots/version-diff.png" });
await browser.close();
await api(`/api/pages/${pageId}`, { method: "DELETE" });
console.log("cleaned");
