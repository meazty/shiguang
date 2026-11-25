import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "引用伪元素", workspaceId: data.activeId }),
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
await page.keyboard.type("普通段落");
await page.keyboard.press("Enter");
await page.keyboard.type("/引用");
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 500));
console.log(
  await page.evaluate(() => {
    const q = document.querySelector('[data-content-type="quote"]');
    const quoteOuter = q?.closest(".bn-block-outer");
    const pOuter = document.querySelector('.bn-block-content[data-content-type="paragraph"]')?.closest(".bn-block-outer");
    const read = (el) => {
      if (!el) return null;
      const b = getComputedStyle(el, "::before");
      const a = getComputedStyle(el, "::after");
      return {
        before: {
          content: b.content,
          width: b.width,
          height: b.height,
          background: b.backgroundColor,
          borderLeft: b.borderLeft,
          left: b.left,
          position: b.position,
          display: b.display,
        },
        after: { content: a.content, width: a.width, height: a.height, background: a.backgroundColor, left: a.left },
      };
    };
    return { quote: read(quoteOuter), paragraph: read(pOuter) };
  }),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
