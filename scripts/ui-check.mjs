import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3212";
const CHROME =
  process.env.CHROME_PATH ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  protocolTimeout: 30000,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 250)));

const created = await (
  await fetch(base + "/api/pages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "UI 检查", icon: "🌿" }),
  })
).json();

await page.goto(`${base}/p/${created.page.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1400));

// 斜杠菜单
await page.click(".bn-editor");
await page.keyboard.type("今天想做点什么");
await page.keyboard.press("Enter");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "shots/ui-slash.png" });

// 关闭菜单，输入并全选触发浮动工具栏
await page.keyboard.press("Escape");
await page.keyboard.type("选中这段文字看看工具栏");
await page.keyboard.down("Shift");
for (let i = 0; i < 12; i += 1) await page.keyboard.press("ArrowLeft");
await page.keyboard.up("Shift");
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "shots/ui-toolbar.png" });

// 侧边菜单（hover 块左侧）
await page.keyboard.press("ArrowRight");
await page.click(".bn-editor");
const box = await page.evaluate(() => {
  const el = document.querySelector('[data-content-type="paragraph"]');
  const r = el?.getBoundingClientRect();
  return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
});
if (box) {
  await page.mouse.move(box.x + 4, box.y + box.h / 2);
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: "shots/ui-side.png" });
}

await fetch(`${base}/api/pages/${created.page.id}`, { method: "DELETE" });
await browser.close();
