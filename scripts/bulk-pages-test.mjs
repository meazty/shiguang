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

const a = await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({ title: "批量页面 A" }),
});
const b = await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({ title: "批量页面 B" }),
});
const target = await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({ title: "批量目标" }),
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
await page.goto(`${base}/p/${a.page.id}`, { waitUntil: "networkidle0" });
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
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => {
  for (const title of ["批量页面 A", "批量页面 B"]) {
    const row = [...document.querySelectorAll(".sidebar-row")].find((element) =>
      element.textContent?.includes(title),
    );
    row?.querySelector('[role="checkbox"]')?.click();
  }
});
await new Promise((r) => setTimeout(r, 250));
await page.screenshot({ path: "shots/bulk-select.png" });
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "标签")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.type('input[placeholder="输入标签名"]', "批量测试");
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === "添加标签")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
const pages = await api("/api/pages");
const tagged = pages.pages
  .filter((p) => [a.page.id, b.page.id].includes(p.id))
  .map((p) => ({ title: p.title, tags: p.tags }));
console.log("tagged", tagged);

const moved = await api("/api/pages/bulk", {
  method: "POST",
  body: JSON.stringify({
    ids: [a.page.id, b.page.id],
    action: "move",
    parentId: target.page.id,
  }),
});
console.log("move", moved);
const archived = await api("/api/pages/bulk", {
  method: "POST",
  body: JSON.stringify({ ids: [target.page.id], action: "archive" }),
});
console.log("archive", archived);
await browser.close();
await api(`/api/pages/${target.page.id}`, { method: "DELETE" });
console.log("cleaned");
