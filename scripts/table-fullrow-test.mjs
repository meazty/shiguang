import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "整行合并测试", parentId: null }),
  })
).json();
const id = created.page.id;

const text = (v) => [{ type: "text", text: v, styles: {} }];
const cell = (v, cs = 1, rs = 1) => ({
  type: "tableCell",
  props: { colspan: cs, rowspan: rs, backgroundColor: "default", textColor: "default", textAlignment: "left" },
  content: text(v),
});
const doc = (rows) => [
  {
    id: "t",
    type: "table",
    props: { textColor: "default" },
    content: { type: "tableContent", columnWidths: [null, null], rows },
    children: [],
  },
];

const put = (rows) =>
  fetch(`${base}/api/pages/${id}/doc`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ doc: doc(rows) }),
  });

await put([{ cells: [cell("211212122")] }, { cells: [cell("11212122")] }]);

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 200)));

async function load() {
  await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-content-type="table"] table');
  await new Promise((r) => setTimeout(r, 700));
}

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

const merge = async (from, to) => {
  const a = await point(...from);
  const b = await point(...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 400));
  console.log("menu:", JSON.stringify(await page.evaluate(() =>
    Array.from(document.querySelectorAll(".lm-table-tools button")).map((b) => ({
      label: b.textContent,
      disabled: b.disabled,
    })),
  )));
  await page.evaluate(() => {
    Array.from(document.querySelectorAll(".lm-table-tools button"))
      .find((b) => b.textContent === "合并")
      ?.click();
  });
  await new Promise((r) => setTimeout(r, 800));
};

const read = () =>
  page.evaluate(async (pageId) => {
    const data = await (await fetch(`/api/pages/${pageId}/doc`)).json();
    const table = JSON.parse(data.doc).find((b) => b.type === "table");
    return table.content.rows.map((row) =>
      row.cells.map((c) => ({
        t: (c.content ?? []).map((n) => n.text ?? "").join(""),
        cs: c.props.colspan,
        rs: c.props.rowspan,
      })),
    );
  }, id);

await load();
await merge([0, 0], [1, 0]);
console.log("full-row merge:", JSON.stringify(await read()));
await page.screenshot({ path: "shots/table-fullrow-merge.png" });

await put([{ cells: [cell("A"), cell("B")] }, { cells: [cell("C"), cell("D")] }]);
await load();
await merge([0, 0], [1, 0]);
console.log("partial merge:", JSON.stringify(await read()));

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
