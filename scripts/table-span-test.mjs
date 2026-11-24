import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "跨列表格合并测试", parentId: null }),
  })
).json();
const id = created.page.id;

const text = (value) => [{ type: "text", text: value, styles: {} }];
const cell = (value, colspan = 1, rowspan = 1) => ({
  type: "tableCell",
  props: {
    colspan,
    rowspan,
    backgroundColor: "default",
    textColor: "default",
    textAlignment: "left",
  },
  content: text(value),
});
const doc = [
  {
    id: "tbl4",
    type: "table",
    props: { textColor: "default" },
    content: {
      type: "tableContent",
      columnWidths: [null, null, null],
      rows: [
        { cells: [cell("X", 2, 1), cell("B")] },
        { cells: [cell("C"), cell("D"), cell("E")] },
      ],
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

const point = (row, cellIndex) =>
  page.evaluate(
    ({ row, cellIndex }) => {
      const table = document.querySelector('[data-content-type="table"] table');
      const td = table?.rows[row]?.cells[cellIndex];
      if (!td) return null;
      const rect = td.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    },
    { row, cellIndex },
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

const menu = () =>
  page.evaluate(() => {
    const tools = document.querySelector(".lm-table-tools");
    return tools
      ? Array.from(tools.querySelectorAll("button")).map((b) => ({
          label: b.textContent,
          disabled: b.disabled,
        }))
      : null;
  });

/* select C and D on the second row (table already has a colspan cell above) */
const c = await point(1, 0);
const d = await point(1, 1);
await page.mouse.move(c.x, c.y);
await page.mouse.down();
await page.mouse.move(d.x, d.y, { steps: 6 });
await page.mouse.up();
await new Promise((resolve) => setTimeout(resolve, 500));
console.log("menu:", JSON.stringify(await menu()));
await page.screenshot({ path: "shots/table-span-merge.png" });

await page.evaluate(() => {
  Array.from(document.querySelectorAll(".lm-table-tools button"))
    .find((b) => b.textContent === "合并")
    ?.click();
});
await new Promise((resolve) => setTimeout(resolve, 700));
console.log("after merge:", JSON.stringify(await read()));

/* split the pre-existing X cell */
const x = await point(0, 0);
await page.mouse.click(x.x, x.y);
await new Promise((resolve) => setTimeout(resolve, 400));
console.log("menu on X:", JSON.stringify(await menu()));
await page.evaluate(() => {
  Array.from(document.querySelectorAll(".lm-table-tools button"))
    .find((b) => b.textContent === "拆分")
    ?.click();
});
await new Promise((resolve) => setTimeout(resolve, 700));
console.log("after split X:", JSON.stringify(await read()));

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
