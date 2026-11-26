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
  return { status: response.status, data: await response.json() };
}

const page = await api("/api/pages", {
  method: "POST",
  body: JSON.stringify({
    title: "快捷键与恢复码测试",
    doc: [
      {
        id: "k1",
        type: "paragraph",
        content: [{ type: "text", text: "保存前", styles: {} }],
        children: [],
      },
    ],
  }),
});
const pageId = page.data.page.id;
const locked = await api(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "lock", password: "test1234" }),
});
const code = locked.data.recoveryCode;
console.log("recoveryCode", code);
const wrong = await api(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "recover", code: "AAAA-BBBB-CCCC" }),
});
console.log("wrong recover", wrong.status);
const recovered = await api(`/api/pages/${pageId}/lock`, {
  method: "POST",
  body: JSON.stringify({ action: "recover", code }),
});
console.log("recover", recovered.status, recovered.data);

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const tab = await browser.newPage();
await tab.setCookie({
  name: "sg_session",
  value: `${expires}.${signature}`,
  domain: "localhost",
  path: "/",
});
await tab.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await tab.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await tab.click(".bn-editor");
await tab.keyboard.press("End");
await tab.keyboard.type("，快捷键保存");
await tab.keyboard.down("Control");
await tab.keyboard.press("s");
await tab.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 900));
console.log(
  "status",
  await tab.evaluate(
    () =>
      [...document.querySelectorAll("span")].find((span) =>
        /已保存|保存中|待同步/.test(span.textContent ?? ""),
      )?.textContent,
  ),
);
const saved = await api(`/api/pages/${pageId}/doc`);
console.log("serverSaved", saved.data.doc?.includes("快捷键保存"));
await browser.close();
await api(`/api/pages/${pageId}`, { method: "DELETE" });
console.log("cleaned");
