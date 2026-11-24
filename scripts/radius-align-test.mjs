import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "半径与居中测试", parentId: null }),
  })
).json();
const id = created.page.id;

const text = (v) => [{ type: "text", text: v, styles: {} }];
const cell = (v) => ({
  type: "tableCell",
  props: { colspan: 1, rowspan: 1, backgroundColor: "default", textColor: "default", textAlignment: "left" },
  content: text(v),
});
await fetch(`${base}/api/pages/${id}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    doc: [
      {
        id: "t",
        type: "table",
        props: { textColor: "default" },
        content: {
          type: "tableContent",
          columnWidths: [null, null],
          rows: [{ cells: [cell("A"), cell("B")] }, { cells: [cell("C"), cell("D")] }],
        },
        children: [],
      },
      {
        id: "code",
        type: "codeBlock",
        props: { language: "ts" },
        content: text("const a = 1;"),
        children: [],
      },
    ],
  }),
});

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await page.waitForSelector('[data-content-type="table"] table');
await new Promise((r) => setTimeout(r, 800));

const a = await page.evaluate(() => {
  const table = document.querySelector('[data-content-type="table"] table');
  const td = table.rows[0].cells[0];
  const rect = td.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
});
const b = await page.evaluate(() => {
  const table = document.querySelector('[data-content-type="table"] table');
  const td = table.rows[0].cells[1];
  const rect = td.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
});
await page.mouse.move(a.x, a.y);
await page.mouse.down();
await page.mouse.move(b.x, b.y, { steps: 5 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 500));

async function radii() {
  return page.evaluate(() => {
    const tools = document.querySelector(".lm-table-tools");
    const button = tools?.querySelector(".lm-table-tool");
    const code = document.querySelector('[data-content-type="codeBlock"]');
    const r = (el) => (el ? getComputedStyle(el).borderRadius : null);
    return { tools: r(tools), button: r(button), code: r(code) };
  });
}

console.log("default (medium):", JSON.stringify(await radii()));

await page.evaluate(() => {
  document.documentElement.dataset.radius = "none";
});
await new Promise((r) => setTimeout(r, 200));
console.log("radius none:", JSON.stringify(await radii()));

await page.evaluate(() => {
  document.documentElement.dataset.radius = "large";
});
await new Promise((r) => setTimeout(r, 200));
console.log("radius large:", JSON.stringify(await radii()));
await page.evaluate(() => {
  document.documentElement.dataset.radius = "medium";
});
await new Promise((r) => setTimeout(r, 200));

/* vertical centering of the menu buttons */
const align = await page.evaluate(() => {
  const tools = document.querySelector(".lm-table-tools");
  const button = tools.querySelector(".lm-table-tool");
  const box = tools.getBoundingClientRect();
  const btn = button.getBoundingClientRect();
  return {
    topGap: Math.round(btn.top - box.top),
    bottomGap: Math.round(box.bottom - btn.bottom),
    toolsHeight: Math.round(box.height),
  };
});
console.log("menu alignment:", JSON.stringify(align));
await page.screenshot({ path: "shots/table-menu-align.png" });

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
