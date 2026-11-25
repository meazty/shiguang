import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "分栏两栏内容", workspaceId: data.activeId }),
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
await page.keyboard.type("左栏内容");
await new Promise((r) => setTimeout(r, 300));
const second = await page.evaluate(() => {
  const columns = document.querySelector('[data-content-type="columns"]');
  const group = columns?.closest(".bn-block")?.querySelector(":scope > .bn-block-group");
  const cols = [...(group?.children ?? [])];
  const target = cols[1]?.querySelector(".bn-inline-content");
  if (!target) return null;
  const rect = target.getBoundingClientRect();
  return { x: rect.x + 10, y: rect.y + rect.height / 2 };
});
if (second) {
  await page.mouse.click(second.x, second.y);
  await page.keyboard.type("右栏内容");
}
await new Promise((r) => setTimeout(r, 800));
console.log(
  await page.evaluate(() => {
    const columns = document.querySelector('[data-content-type="columns"]');
    const block = columns?.closest(".bn-block");
    const group = block?.querySelector(":scope > .bn-block-group");
    const cols = [...(group?.children ?? [])];
    return {
      text: block?.textContent,
      widths: cols.map((c) => Math.round(c.getBoundingClientRect().width)),
      dividers: cols.map((c) => getComputedStyle(c).borderLeft),
    };
  }),
);
await page.screenshot({ path: "shots/columns-filled.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
