import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const workspaceId = data.activeId;
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "菜单样式测试", workspaceId }),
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
await page.keyboard.type("菜单测试");
await new Promise((r) => setTimeout(r, 300));

const box = await page.$eval(".bn-block-content", (el) => {
  const rect = el.getBoundingClientRect();
  return { x: rect.x, y: rect.y, h: rect.height };
});
await page.mouse.move(box.x + 20, box.y + box.h / 2);
await new Promise((r) => setTimeout(r, 400));
await page.click('button[title*="拖动排序"]');
await new Promise((r) => setTimeout(r, 300));
console.log(
  "block menu:",
  JSON.stringify(
    await page.evaluate(() => {
      const menu = document.querySelector(".lm-block-menu");
      if (!menu) return null;
      const rows = [...menu.querySelectorAll(":scope > button")];
      const grid = [...menu.querySelectorAll(".lm-block-menu-grid button")];
      return {
        width: Math.round(menu.getBoundingClientRect().width),
        height: Math.round(menu.getBoundingClientRect().height),
        rowHeights: rows.map((r) => Math.round(r.getBoundingClientRect().height)),
        gridHeight: grid[0] ? Math.round(grid[0].getBoundingClientRect().height) : null,
      };
    }),
  ),
);
await page.screenshot({ path: "shots/block-menu-compact.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 200));

await page.click(".bn-editor");
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 500));
console.log(
  "slash menu:",
  JSON.stringify(
    await page.evaluate(() => {
      const menu = document.querySelector(".lm-menu");
      if (!menu) return null;
      return {
        width: Math.round(menu.getBoundingClientRect().width),
        height: Math.round(menu.getBoundingClientRect().height),
        scrollWidth: menu.scrollWidth,
        clientWidth: menu.clientWidth,
        scrollHeight: menu.scrollHeight,
        clientHeight: menu.clientHeight,
        groups: [...menu.querySelectorAll(".lm-menu-group-label")].map(
          (n) => n.textContent,
        ),
        items: menu.querySelectorAll(".lm-menu-item").length,
      };
    }),
  ),
);
await page.screenshot({ path: "shots/slash-menu-horizontal.png" });
await browser.close();

await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
