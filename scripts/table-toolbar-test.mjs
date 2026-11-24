import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "表格工具条测试", parentId: null }),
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
    id: "tbl2",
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
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await page.waitForSelector('[data-content-type="table"] table', { timeout: 20000 });
await new Promise((resolve) => setTimeout(resolve, 800));

async function hover(row, col) {
  const position = await page.evaluate(
    ({ row, col }) => {
      const table = document.querySelector('[data-content-type="table"] table');
      const td = table?.rows[row]?.cells[col];
      if (!td) return null;
      const rect = td.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    },
    { row, col },
  );
  if (position) {
    await page.mouse.move(position.x, position.y);
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
}

async function read() {
  return page.evaluate(async (pageId) => {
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
}

await hover(0, 0);
await page.screenshot({ path: "shots/table-toolbar.png" });
console.log("toolbar visible:", await page.evaluate(() => Boolean(document.querySelector(".lm-table-tools"))));

await page.click(".lm-table-tools button:nth-child(1)");
await new Promise((resolve) => setTimeout(resolve, 600));
console.log("merged:", JSON.stringify(await read()));

await hover(0, 0);
const tools = await page.evaluate(() =>
  Array.from(document.querySelectorAll(".lm-table-tools button")).map((b) => ({
    label: b.textContent,
    disabled: b.disabled,
  })),
);
console.log("split state:", JSON.stringify(tools));

await page.click(".lm-table-tools button:nth-child(3)");
await new Promise((resolve) => setTimeout(resolve, 600));
console.log("split:", JSON.stringify(await read()));

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
