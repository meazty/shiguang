import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "块菜单宽列测试", workspaceId: workspaces.activeId }),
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
        content: [{ type: "text", text: "这是一段用来测试块菜单的文字。", styles: {} }],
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
console.log("handles:", handles.length);
if (handles[1]) await handles[1].click();
await new Promise((r) => setTimeout(r, 400));
console.log(
  "menu:",
  await page.evaluate(() => {
    const el = document.querySelector(".lm-block-menu");
    return el
      ? {
          height: Math.round(el.getBoundingClientRect().height),
          trigger: Boolean(document.querySelector(".lm-block-menu-trigger")),
        }
      : null;
  }),
);
await page.screenshot({ path: "shots/block-menu-narrow.png" });
await page.click(".lm-block-menu-trigger");
await new Promise((r) => setTimeout(r, 300));
console.log(
  "convert:",
  await page.evaluate(() => {
    const el = document.querySelector(".lm-block-convert-menu");
    return el
      ? {
          height: Math.round(el.getBoundingClientRect().height),
          width: Math.round(el.getBoundingClientRect().width),
          items: el.querySelectorAll("button").length,
        }
      : null;
  }),
);
await page.screenshot({ path: "shots/block-menu-convert.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
