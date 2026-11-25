import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "折叠分栏测试", workspaceId: data.activeId }),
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

/* toggle */
await page.click(".bn-editor");
await page.keyboard.type("/折叠");
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 600));
await page.keyboard.type("折叠标题");
await new Promise((r) => setTimeout(r, 800));
console.log(
  "toggle:",
  await page.evaluate(() => {
    const toggle = document.querySelector('.lm-toggle');
    const outer = toggle?.closest(".bn-block-outer");
    return {
      children: outer?.querySelectorAll(":scope > .bn-block > .bn-block-group > .bn-block-outer").length,
      text: outer?.textContent,
      open: toggle?.getAttribute("data-open"),
    };
  }),
);
await page.evaluate(() => {
  const toggle = document.querySelector(".lm-toggle");
  toggle?.querySelector("button")?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "toggle closed child display:",
  await page.evaluate(() => {
    const toggle = document.querySelector(".lm-toggle");
    const outer = toggle?.closest(".bn-block-outer");
    const group = outer?.querySelector(":scope > .bn-block > .bn-block-group");
    return group ? getComputedStyle(group).display : null;
  }),
);

/* columns */
await page.click(".bn-editor");
await page.keyboard.press("Control+End");
await page.keyboard.press("Enter");
await page.keyboard.type("/分栏");
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 700));
console.log(
  "columns:",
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
await page.screenshot({ path: "shots/toggle-columns.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
