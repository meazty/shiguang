import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
// page "哈哈" — no icon/cover expected
const pageId = "3930830f-0000-0000-0000-000000000000";
const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((p) => p.title === "哈哈") ?? pages.pages[0];

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));

const actionsSelector = ".group\\/head > div:first-child";
const read = () =>
  page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    return {
      opacity: getComputedStyle(el).opacity,
      labels: [...el.querySelectorAll("button")].map((b) => b.textContent.trim()),
    };
  }, actionsSelector);

console.log("idle:", JSON.stringify(await read()));

const title = await page.$(".page-title");
const box = await title.boundingBox();
await page.mouse.move(box.x + 40, box.y + 10);
await new Promise((r) => setTimeout(r, 350));
console.log("hover:", JSON.stringify(await read()));
await page.screenshot({ path: "shots/header-actions.png" });

/* click 添加图标 */
await page.evaluate(() => {
  const el = document.querySelector(".group\\/head > div:first-child");
  [...el.querySelectorAll("button")].find((b) => b.textContent.includes("添加图标"))?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log("icon dialog:", await page.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))));
await page.keyboard.press("Escape");

await page.mouse.move(box.x + 40, box.y + 10);
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => {
  const el = document.querySelector(".group\\/head > div:first-child");
  [...el.querySelectorAll("button")].find((b) => b.textContent.includes("添加评论"))?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log("comments open:", await page.evaluate(() => Boolean(document.querySelector('aside, [data-comments-panel], .comments-panel'))));

await browser.close();
