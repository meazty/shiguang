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
const cell = (text) => ({
  type: "tableCell",
  props: {
    colspan: 1,
    rowspan: 1,
    backgroundColor: "default",
    textColor: "default",
    textAlignment: "left",
  },
  content: [{ type: "text", text, styles: {} }],
  children: [],
});
const created = await fetch(`${base}/api/pages`, {
  method: "POST",
  headers: { "Content-Type": "application/json", cookie },
  body: JSON.stringify({
    title: "P5 表格测试",
    doc: [
      {
        id: crypto.randomUUID(),
        type: "table",
        props: { textColor: "default" },
        content: {
          type: "tableContent",
          columnWidths: [120, 120],
          rows: [
            { cells: [cell("A1"), cell("B1")] },
            { cells: [cell("A2"), cell("B2")] },
          ],
        },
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
await page.goto(`${base}/p/${pageInfo.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.click("td");
await new Promise((r) => setTimeout(r, 300));
console.log(
  "tools",
  await page.evaluate(() => ({
    visible: Boolean(document.querySelector(".lm-table-tools")),
    buttons: [...document.querySelectorAll(".lm-table-tool")].map((button) =>
      button.textContent.trim(),
    ),
  })),
);
await page.screenshot({ path: "shots/table-menu.png" });
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-table-tool")]
    .find((button) => button.textContent.trim() === "删除列")
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
let doc = await fetch(`${base}/api/pages/${pageInfo.id}/doc`, {
  headers: { cookie },
}).then((response) => response.json());
let table = JSON.parse(doc.doc)[0];
console.log("afterDeleteColumn", table.content.rows[0].cells.length);

await page.click("td");
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-table-tool")]
    .find((button) => button.textContent.trim() === "删除行")
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
doc = await fetch(`${base}/api/pages/${pageInfo.id}/doc`, {
  headers: { cookie },
}).then((response) => response.json());
table = JSON.parse(doc.doc)[0];
console.log("afterDeleteRow", table.content.rows.length, "cols", table.content.rows[0].cells.length);

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await new Promise((r) => setTimeout(r, 300));
await page.click("td");
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: "shots/mobile-table-menu.png" });
console.log(
  "mobileToolbar",
  await page.evaluate(() => {
    const tools = document.querySelector(".lm-table-tools");
    const rect = tools?.getBoundingClientRect();
    return rect
      ? {
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }
      : null;
  }),
);

await browser.close();
await fetch(`${base}/api/pages/${pageInfo.id}`, {
  method: "DELETE",
  headers: { cookie },
});
console.log("cleaned");
