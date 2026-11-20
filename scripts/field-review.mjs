import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200)));

const pages = await (await fetch(base + "/api/pages")).json();
const main = pages.pages.find((p) => p.title.includes("安放")) ?? pages.pages[0];
await page.goto(`${base}/p/${main.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));

// 设置：偏好
await page.click('[aria-label="设置"]');
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/settings.png" });
await page.click('[aria-label="关闭设置"]');
await new Promise((r) => setTimeout(r, 400));

// 命令面板（聚焦态）
await page.keyboard.down("Control");
await page.keyboard.press("KeyK");
await page.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/palette-focus.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));

// 评论输入框（聚焦态）
await page.click('[title="评论"]');
await new Promise((r) => setTimeout(r, 500));
const textarea = await page.$("aside textarea");
if (textarea) {
  await textarea.click();
  await new Promise((r) => setTimeout(r, 300));
}
await page.screenshot({ path: "shots/comment-focus.png" });

await browser.close();
