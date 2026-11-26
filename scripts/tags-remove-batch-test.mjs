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
const session = `${expires}.${signature}`;
const headers = { cookie: `sg_session=${session}` };

const workspace = await (
  await fetch("http://localhost:3210/api/workspaces", { headers })
).json();
const created = await (
  await fetch("http://localhost:3210/api/pages", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      title: "批量移除标签测试",
      workspaceId: workspace.activeId,
    }),
  })
).json();
const pageId = created.page.id;
await fetch(`http://localhost:3210/api/pages/${pageId}`, {
  method: "PATCH",
  headers: { ...headers, "content-type": "application/json" },
  body: JSON.stringify({ tags: ["测试批量移除"] }),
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
  value: session,
  domain: "localhost",
  path: "/",
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(
  "http://localhost:3210/tags/%E6%B5%8B%E8%AF%95%E6%89%B9%E9%87%8F%E7%A7%BB%E9%99%A4",
  { waitUntil: "networkidle0" },
);
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  document
    .querySelector('[role="checkbox"][aria-label^="选择页面"]')
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.startsWith("移除 #"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent?.trim() === "移除标签")
    ?.click();
});
await new Promise((r) => setTimeout(r, 1500));
console.log(
  await page.evaluate(() => ({
    message: document.body.innerText.match(/已从[^\n]*|移除失败[^\n]*/)?.[0],
    pageVisible: document.body.innerText.includes("批量移除标签测试"),
    empty: document.body.innerText.includes("这个标签下还没有页面"),
  })),
);
await page.screenshot({ path: "shots/tags-remove-batch.png" });
await browser.close();

const check = await (
  await fetch(`http://localhost:3210/api/pages/${pageId}`, { headers })
).json();
console.log("page tags after", check.page?.tags);
await fetch(`http://localhost:3210/api/pages/${pageId}`, {
  method: "DELETE",
  headers,
});
console.log("cleaned", pageId);
