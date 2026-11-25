import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "引用线条", workspaceId: data.activeId }),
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
await page.setViewport({ width: 1440, height: 700 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("/引用");
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => {
    const target = document.querySelector('[data-content-type="quote"] blockquote');
    const result = [];
    let node = target;
    while (node && result.length < 6) {
      const s = getComputedStyle(node);
      result.push({
        tag: node.tagName,
        cls: String(node.className).slice(0, 60),
        border: s.border,
        borderLeft: s.borderLeft,
        padding: s.padding,
        margin: s.margin,
        boxShadow: s.boxShadow,
        background: s.backgroundColor,
        before: getComputedStyle(node, "::before").content,
        beforeBorder: getComputedStyle(node, "::before").borderLeft,
        beforeBg: getComputedStyle(node, "::before").backgroundColor,
        after: getComputedStyle(node, "::after").content,
        afterBorder: getComputedStyle(node, "::after").borderLeft,
        afterBg: getComputedStyle(node, "::after").backgroundColor,
      });
      node = node.parentElement;
    }
    return result;
  }),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
