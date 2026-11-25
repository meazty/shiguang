import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "方向键测试", workspaceId: data.activeId }),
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
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 500));

const activeTitle = () =>
  page.evaluate(
    () => document.querySelector(".lm-menu-item.is-active .lm-menu-title")?.textContent,
  );

console.log("start:", await activeTitle());
await page.keyboard.press("ArrowRight");
await new Promise((r) => setTimeout(r, 150));
console.log("right:", await activeTitle());
await page.keyboard.press("ArrowDown");
await new Promise((r) => setTimeout(r, 150));
console.log("down:", await activeTitle());
await page.keyboard.press("ArrowLeft");
await new Promise((r) => setTimeout(r, 150));
console.log("left:", await activeTitle());
await page.keyboard.press("ArrowRight");
await new Promise((r) => setTimeout(r, 150));
await page.keyboard.press("ArrowUp");
await new Promise((r) => setTimeout(r, 150));
console.log("back up:", await activeTitle());
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 600));
console.log(
  "after enter:",
  await page.evaluate(() => ({
    menu: Boolean(document.querySelector(".lm-menu")),
    heading: Boolean(document.querySelector('[data-content-type="heading"]')),
    text: document.querySelector(".bn-editor")?.textContent?.slice(0, 40),
  })),
);
await page.screenshot({ path: "shots/slash-keyboard-test.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
