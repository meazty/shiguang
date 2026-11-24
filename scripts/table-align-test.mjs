import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "表格对齐测试", parentId: null }),
  })
).json();
const id = created.page.id;

const text = (v) => [{ type: "text", text: v, styles: {} }];
const cell = (v, align = "left") => ({
  type: "tableCell",
  props: { colspan: 1, rowspan: 1, backgroundColor: "default", textColor: "default", textAlignment: align },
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

const read = () =>
  page.evaluate(async (pageId) => {
    const data = await (await fetch(`/api/pages/${pageId}/doc`)).json();
    const table = JSON.parse(data.doc).find((b) => b.type === "table");
    return table.content.rows.map((row) => row.cells.map((c) => c.props.textAlignment));
  }, id);

const a = await point(0, 0);
const b = await point(0, 1);
await page.mouse.move(a.x, a.y);
await page.mouse.down();
await page.mouse.move(b.x, b.y, { steps: 5 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 400));

const buttons = await page.evaluate(() =>
  [...document.querySelectorAll(".lm-table-tools button")].map((b) => ({
    label: b.textContent || b.getAttribute("aria-label"),
    title: b.getAttribute("title"),
    active: b.classList.contains("is-active"),
  })),
);
console.log("toolbar:", JSON.stringify(buttons));

await page.evaluate(() => {
  [...document.querySelectorAll(".lm-table-tools button")]
    .find((b) => b.getAttribute("aria-label") === "居中对齐")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log("after center:", JSON.stringify(await read()));

await page.evaluate(() => {
  [...document.querySelectorAll(".lm-table-tools button")]
    .find((b) => b.getAttribute("aria-label") === "右对齐")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log("after right:", JSON.stringify(await read()));

await page.mouse.click(a.x, a.y);
await new Promise((r) => setTimeout(r, 300));
const active = await page.evaluate(() =>
  [...document.querySelectorAll(".lm-table-tools button")].map((b) => ({
    label: b.getAttribute("aria-label") ?? b.textContent,
    active: b.classList.contains("is-active"),
  })),
);
console.log("active state:", JSON.stringify(active));
await page.screenshot({ path: "shots/table-align.png" });

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
