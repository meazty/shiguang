import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
async function create(title) {
  return (
    await (
      await fetch(`${base}/api/pages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, workspaceId: workspaces.activeId }),
      })
    ).json()
  ).page;
}
const a = await create("拖拽UI-A");
const b = await create("拖拽UI-B");

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

await page.evaluate((fromId) => {
  const from = document.querySelector(`[data-page-row="${fromId}"]`);
  if (!from) throw new Error("from missing");
  const dt = new DataTransfer();
  window.__dt = dt;
  from.dispatchEvent(
    new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }),
  );
}, a.id);
await new Promise((r) => setTimeout(r, 200));

await page.evaluate((toId) => {
  const to = document.querySelector(`[data-page-row="${toId}"]`);
  if (!to) throw new Error("to missing");
  const rect = to.getBoundingClientRect();
  to.dispatchEvent(
    new DragEvent("dragover", {
      bubbles: true,
      cancelable: true,
      clientY: rect.top + rect.height * 0.5,
      dataTransfer: window.__dt,
    }),
  );
}, b.id);
await new Promise((r) => setTimeout(r, 250));
console.log(
  "inside style:",
  await page.evaluate(() => {
    const el = document.querySelector(".drop-inside");
    if (!el) return null;
    const s = getComputedStyle(el);
    return { radius: s.borderRadius, outline: s.outline, shadow: s.boxShadow };
  }),
);
console.log(
  "indicator:",
  await page.evaluate(() => ({
    after: document.querySelectorAll(".drop-after").length,
    before: document.querySelectorAll(".drop-before").length,
    inside: document.querySelectorAll(".drop-inside").length,
  })),
);
await page.screenshot({ path: "shots/sidebar-drag-indicator.png" });

await page.evaluate((toId) => {
  const to = document.querySelector(`[data-page-row="${toId}"]`);
  const rect = to.getBoundingClientRect();
  to.dispatchEvent(
    new DragEvent("drop", {
      bubbles: true,
      cancelable: true,
      clientY: rect.top + rect.height * 0.5,
      dataTransfer: window.__dt,
    }),
  );
}, b.id);
await new Promise((r) => setTimeout(r, 1000));

const after = (await (await fetch(`${base}/api/pages`)).json()).pages
  .filter((p) => p.title.startsWith("拖拽UI"))
  .map((p) => `${p.title}:${p.parentId ? "child" : "root"}`);
console.log("after UI drag:", after);
await browser.close();
for (const item of [a, b]) {
  await fetch(`${base}/api/pages/${item.id}`, { method: "DELETE" });
}
