import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "分栏调试", workspaceId: data.activeId }),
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
    if (!columns) return "no columns";
    const outer = columns.closest(".bn-block-outer");
    return {
      html: outer?.outerHTML.slice(0, 2500),
      text: outer?.textContent,
      rect: outer?.getBoundingClientRect().toJSON(),
    };
  }),
);
await page.screenshot({ path: "shots/columns-debug.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
