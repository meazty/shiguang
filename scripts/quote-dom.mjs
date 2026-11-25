import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "引用DOM", workspaceId: data.activeId }),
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
    const quote = document.querySelector('[data-content-type="quote"]');
    return quote?.closest(".bn-block-outer")?.outerHTML.slice(0, 1800);
  }),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
