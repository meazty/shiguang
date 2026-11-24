import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "表格菜单位置测试", parentId: null }),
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
        id: "p0",
        type: "paragraph",
        props: {},
        content: text("这是一段用于测试文字选中的普通段落内容"),
        children: [],
      },
      {
        id: "t",
        type: "table",
        props: { textColor: "default" },
        content: {
          type: "tableContent",
          columnWidths: [null, null, null, null],
          rows: [
            { cells: [cell("21121212"), cell("22")] },
            { cells: [cell("11212122")] },
            { cells: [cell(""), cell(""), cell(""), cell("")] },
          ],
        },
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

const point = (row, index) =>
  page.evaluate(
    ({ row, index }) => {
      const td = document.querySelector('[data-content-type="table"] table')?.rows[row]?.cells[index];
      if (!td) return null;
      const rect = td.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    },
    { row, index },
  );

const a = await point(2, 1);
const b = await point(2, 2);
await page.mouse.move(a.x, a.y);
await page.mouse.down();
await page.mouse.move(b.x, b.y, { steps: 6 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 600));

const info = await page.evaluate(() => {
  const tools = document.querySelector(".lm-table-tools");
  const toolbar = document.querySelector(".lm-toolbar");
  const attr = document.documentElement.dataset.tableSelecting;
  const selected = document.querySelector(".lm-table-selected");
  return {
    attr,
    menu: tools ? { left: Math.round(tools.getBoundingClientRect().left), top: Math.round(tools.getBoundingClientRect().top) } : null,
    selection: selected ? { left: Math.round(selected.getBoundingClientRect().left) } : null,
    formattingVisible: toolbar ? getComputedStyle(toolbar).display !== "none" : false,
  };
});
console.log("cell selection:", JSON.stringify(info));
await page.screenshot({ path: "shots/table-menu-pos.png" });

/* select text in the paragraph above and check the formatting toolbar is back */
await page.evaluate(() => {
  const p = document.querySelector('[data-id="p0"] .bn-inline-content');
  const range = document.createRange();
  range.selectNodeContents(p);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  p.dispatchEvent(new Event("selectionchange", { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 500));
const after = await page.evaluate(() => {
  const toolbar = document.querySelector(".lm-toolbar");
  return {
    attr: document.documentElement.dataset.tableSelecting,
    formattingVisible: toolbar ? getComputedStyle(toolbar).display !== "none" : false,
  };
});
console.log("text selection:", JSON.stringify(after));

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
