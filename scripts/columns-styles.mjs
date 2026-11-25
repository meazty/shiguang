import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "分栏调试2", workspaceId: data.activeId }),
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
await new Promise((r) => setTimeout(r, 500));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const columns = document.querySelector('[data-content-type="columns"]');
    const outer = columns?.closest(".bn-block-outer");
    const group = outer?.querySelector(":scope > .bn-block > .bn-block-group");
    const cols = [...(group?.children ?? [])];
    const styles = (el) => {
      if (!el) return null;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        display: s.display,
        width: Math.round(r.width),
        height: Math.round(r.height),
        flex: s.flex,
        position: s.position,
        overflow: s.overflow,
        visibility: s.visibility,
        opacity: s.opacity,
      };
    };
    return {
      group: styles(group),
      cols: cols.map((c) => styles(c)),
      colContent: cols.map((c) =>
        styles(c.querySelector('.bn-block-content[data-content-type="column"]')),
      ),
      colInnerGroup: cols.map((c) => styles(c.querySelector(".bn-block-group"))),
      paragraphs: [...(outer?.querySelectorAll('[data-content-type="paragraph"]') ?? [])].map(
        (p) => ({ html: p.innerHTML, ...styles(p) }),
      ),
    };
  }),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
