import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "引用样式测试", workspaceId: data.activeId }),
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
await page.setViewport({ width: 1440, height: 700, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("引用上面的普通文字");
await page.keyboard.press("Enter");
await page.keyboard.type("/引用");
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 500));
await page.keyboard.type("这是一段引用内容");
await new Promise((r) => setTimeout(r, 600));
console.log(
  await page.evaluate(() => {
    const quote = document.querySelector('[data-content-type="quote"]');
    const block = quote?.closest(".bn-block");
    const outer = quote?.closest(".bn-block-outer");
    const s = quote ? getComputedStyle(quote) : null;
    const bs = block ? getComputedStyle(block) : null;
    return {
      quote: s
        ? {
            padding: s.padding,
            margin: s.margin,
            borderLeft: s.borderLeft,
            lineHeight: s.lineHeight,
            height: Math.round(quote.getBoundingClientRect().height),
          }
        : null,
      block: bs
        ? {
            padding: bs.padding,
            margin: bs.margin,
            height: Math.round(block.getBoundingClientRect().height),
          }
        : null,
      outerHeight: outer ? Math.round(outer.getBoundingClientRect().height) : null,
    };
  }),
);
await page.screenshot({ path: "shots/quote-current.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
