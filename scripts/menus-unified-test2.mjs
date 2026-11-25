import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "菜单统一测试", workspaceId: workspaces.activeId }),
  })
).json();
const pageId = created.page.id;
await fetch(`${base}/api/pages/${pageId}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    doc: [
      {
        id: crypto.randomUUID(),
        type: "paragraph",
        props: {},
        content: [{ type: "text", text: "这是一段用来测试浮动工具栏的文字。", styles: {} }],
        children: [],
      },
    ],
  }),
});
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 800, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1000));

await page.evaluate(() => {
  const target = document.querySelector(".bn-inline-content");
  if (!target) return;
  const range = document.createRange();
  range.selectNodeContents(target);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  document.dispatchEvent(new Event("selectionchange"));
});
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/menus-unified-toolbar.png" });

await page.evaluate(() => window.getSelection()?.removeAllRanges());
const box = await page.$eval(".bn-block-content", (el) => {
  const rect = el.getBoundingClientRect();
  return { x: rect.x, y: rect.y, h: rect.height };
});
await page.mouse.move(box.x + 30, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  document.querySelector('button[title*="拖动排序"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "shots/menus-unified-block.png" });
console.log(
  await page.evaluate(() => {
    const toolbar = document.querySelector(".lm-toolbar");
    const block = document.querySelector(".lm-block-menu");
    const style = (el) =>
      el
        ? {
            radius: getComputedStyle(el).borderRadius,
            shadow: getComputedStyle(el).boxShadow,
          }
        : null;
    return { toolbar: style(toolbar), block: style(block) };
  }),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
