import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "双列菜单测试", workspaceId: workspaces.activeId }),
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
        content: [
          { type: "text", text: "这是一段用来测试双列菜单的文字。", styles: {} },
        ],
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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1000));

const box = await page.$eval(".bn-block-content", (el) => {
  const rect = el.getBoundingClientRect();
  return { x: rect.x, y: rect.y, h: rect.height };
});
await page.mouse.move(box.x + 20, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 400));
const handles = await page.$$(".lm-handle-btn");
if (handles[1]) await handles[1].click();
await new Promise((r) => setTimeout(r, 300));
await page.click(".lm-block-menu-trigger");
await new Promise((r) => setTimeout(r, 300));
console.log(
  "convert columns:",
  await page.evaluate(() =>
    [...document.querySelectorAll(".lm-block-convert-col")].map((col) =>
      [...col.querySelectorAll("button")].map((b) => b.textContent?.trim()),
    ),
  ),
);
await page.screenshot({ path: "shots/convert-columns.png" });
await page.keyboard.press("Escape");
await page.evaluate(() => document.querySelector(".fixed.inset-0")?.click());
await new Promise((r) => setTimeout(r, 300));

/* text style menu */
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
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  document.querySelector('button[title="文本样式"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "text style columns:",
  await page.evaluate(() =>
    [...document.querySelectorAll(".lm-toolbar-menu-col")].map((col) =>
      [...col.querySelectorAll(".lm-toolbar-menu-item")].map((b) =>
        b.textContent?.trim(),
      ),
    ),
  ),
);
await page.screenshot({ path: "shots/text-style-columns.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
