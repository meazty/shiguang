import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "块位置验证", workspaceId: data.activeId }),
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
const top = () =>
  page.evaluate(() =>
    [...document.querySelectorAll(".bn-editor > .bn-block-group > .bn-block-outer")].map(
      (outer) => outer.querySelector("[data-content-type]")?.getAttribute("data-content-type"),
    ),
  );
await page.click(".bn-editor");
await page.keyboard.type("上方");
await page.keyboard.press("Enter");
await page.keyboard.type("/分栏");
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 600));
console.log("after columns:", await top());
await page.keyboard.type("左");
await page.keyboard.press("Enter");
await page.keyboard.press("Enter");
await page.keyboard.type("/标注");
await new Promise((r) => setTimeout(r, 300));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 600));
console.log("after callout:", await top());
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
