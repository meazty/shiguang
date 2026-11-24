import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "跨行拆分测试", parentId: null }),
  })
).json();
const id = created.page.id;

const text = (value) => [{ type: "text", text: value, styles: {} }];
const cell = (value, colspan = 1, rowspan = 1) => ({
  type: "tableCell",
  props: { colspan, rowspan, backgroundColor: "default", textColor: "default", textAlignment: "left" },
  content: text(value),
});
await fetch(`${base}/api/pages/${id}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    doc: [
      {
        id: "tbl5",
        type: "table",
        props: { textColor: "default" },
        content: {
          type: "tableContent",
          columnWidths: [null, null],
          rows: [{ cells: [cell("A", 1, 2), cell("B")] }, { cells: [cell("C")] }],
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
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await page.waitForSelector('[data-content-type="table"] table', { timeout: 20000 });
await new Promise((resolve) => setTimeout(resolve, 800));

const a = await page.evaluate(() => {
  const td = document.querySelector('[data-content-type="table"] table')?.rows[0]?.cells[0];
  if (!td) return null;
  const rect = td.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
});
await page.mouse.click(a.x, a.y);
await new Promise((resolve) => setTimeout(resolve, 400));

const menu = await page.evaluate(() =>
  Array.from(document.querySelectorAll(".lm-table-tools button")).map((b) => ({
    label: b.textContent,
    disabled: b.disabled,
  })),
);
console.log("menu on A:", JSON.stringify(menu));

await page.evaluate(() => {
  Array.from(document.querySelectorAll(".lm-table-tools button"))
    .find((b) => b.textContent === "拆分")
    ?.click();
});
await new Promise((resolve) => setTimeout(resolve, 700));

const rows = await page.evaluate(async (pageId) => {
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
console.log("after split A:", JSON.stringify(rows));

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
