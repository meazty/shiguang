import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "表格选择测试", parentId: null }),
  })
).json();
const id = created.page.id;

const text = (value) => [{ type: "text", text: value, styles: {} }];
const cell = (value) => ({
  type: "tableCell",
  props: {
    colspan: 1,
    rowspan: 1,
    backgroundColor: "default",
    textColor: "default",
    textAlignment: "left",
  },
  content: text(value),
});
const doc = [
  {
    id: "tbl3",
    type: "table",
    props: { textColor: "default" },
    content: {
      type: "tableContent",
      columnWidths: [null, null],
      rows: [{ cells: [cell("A"), cell("B")] }, { cells: [cell("C"), cell("D")] }],
    },
    children: [],
  },
];
await fetch(`${base}/api/pages/${id}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ doc }),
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
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await page.waitForSelector('[data-content-type="table"] table', { timeout: 20000 });
await new Promise((resolve) => setTimeout(resolve, 800));

const point = (row, col) =>
  page.evaluate(
    ({ row, col }) => {
      const table = document.querySelector('[data-content-type="table"] table');
      const td = table?.rows[row]?.cells[col];
      if (!td) return null;
      const rect = td.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    },
    { row, col },
  );

const read = () =>
  page.evaluate(async (pageId) => {
    const data = await (await fetch(`/api/pages/${pageId}/doc`)).json();
    const table = JSON.parse(data.doc).find((block) => block.type === "table");
    return table.content.rows.map((row) =>
      row.cells.map((c) => ({
        text: (c.content ?? []).map((n) => n.text ?? "").join(""),
        colspan: c.props.colspan,
        rowspan: c.props.rowspan,
      })),
    );
  }, id);

const a = await point(0, 0);
const b = await point(0, 1);
await page.mouse.move(a.x, a.y);
await page.mouse.down();
await page.mouse.move(b.x, b.y, { steps: 8 });
await page.mouse.up();
await new Promise((resolve) => setTimeout(resolve, 500));

const menu = await page.evaluate(() => {
  const tools = document.querySelector(".lm-table-tools");
  return tools
    ? Array.from(tools.querySelectorAll("button")).map((b) => ({
        label: b.textContent,
        disabled: b.disabled,
      }))
    : null;
});
console.log("menu after drag:", JSON.stringify(menu));
console.log("highlighted cells:", await page.evaluate(() => document.querySelectorAll(".lm-table-selected").length));
await page.screenshot({ path: "shots/table-select.png" });

await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll(".lm-table-tools button"));
  buttons.find((b) => b.textContent === "合并")?.click();
});
await new Promise((resolve) => setTimeout(resolve, 700));
console.log("after merge:", JSON.stringify(await read()));

/* select the merged cell, then split */
const merged = await point(0, 0);
await page.mouse.click(merged.x, merged.y);
await new Promise((resolve) => setTimeout(resolve, 400));
await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll(".lm-table-tools button"));
  buttons.find((b) => b.textContent === "拆分")?.click();
});
await new Promise((resolve) => setTimeout(resolve, 700));
console.log("after split:", JSON.stringify(await read()));

/* insert row + column */
await page.mouse.click(merged.x, merged.y);
await new Promise((resolve) => setTimeout(resolve, 300));
await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll(".lm-table-tools button"));
  buttons.find((b) => b.textContent === "插入行")?.click();
});
await new Promise((resolve) => setTimeout(resolve, 700));
console.log("after insert row:", JSON.stringify(await read()));

await page.mouse.click(merged.x, merged.y);
await new Promise((resolve) => setTimeout(resolve, 300));
await page.evaluate(() => {
  const buttons = Array.from(document.querySelectorAll(".lm-table-tools button"));
  buttons.find((b) => b.textContent === "插入列")?.click();
});
await new Promise((resolve) => setTimeout(resolve, 700));
console.log("after insert column:", JSON.stringify(await read()));

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
