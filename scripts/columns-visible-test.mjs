import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "分栏可见性测试", workspaceId: data.activeId }),
  })
).json();
const pageId = created.page.id;
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("/分栏");
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const columns = document.querySelector('[data-content-type="columns"]');
    const block = columns?.closest(".bn-block");
    const group = block?.querySelector(":scope > .bn-block-group");
    const cols = [...(group?.children ?? [])];
    return {
      border: block ? getComputedStyle(block).border : null,
      background: block ? getComputedStyle(block).backgroundColor : null,
      widths: cols.map((c) => Math.round(c.getBoundingClientRect().width)),
      heights: cols.map((c) => Math.round(c.getBoundingClientRect().height)),
    };
  }),
);
await page.screenshot({ path: "shots/columns-visible.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });

const pages = await (await fetch(`${base}/api/pages?includeArchived=1`)).json();
for (const item of pages.pages ?? []) {
  if (item.title === "折叠分栏测试") {
    await fetch(`${base}/api/pages/${item.id}`, { method: "DELETE" });
  }
}
