import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "斜杠菜单测试", workspaceId: data.activeId }),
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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 800));
console.log(
  "menus:",
  await page.evaluate(() =>
    [...document.querySelectorAll('[role="listbox"], .lm-menu')].map((n) => ({
      cls: n.className,
      text: n.textContent?.slice(0, 80),
    })),
  ),
);
await page.screenshot({ path: "shots/slash-menu-horizontal.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
