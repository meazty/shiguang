import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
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

const title = await page.$(".page-title");
const titleBox = await title.boundingBox();
await page.mouse.move(titleBox.x + 40, titleBox.y + 10);
await new Promise((r) => setTimeout(r, 250));

await page.evaluate(() => {
  const row = document.querySelector(".group\\/head > div.h-7");
  [...row.querySelectorAll("button")].find((b) => b.textContent.includes("添加图标"))?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  [...dialog.querySelectorAll("button")].find((b) => b.textContent.trim() === "图标")?.click();
});
await new Promise((r) => setTimeout(r, 300));
const iconCount = await page.evaluate(
  () => document.querySelectorAll('[role="dialog"] .grid button').length,
);
await page.evaluate(() => {
  document.querySelector('[role="dialog"] .grid button')?.click();
});
await new Promise((r) => setTimeout(r, 800));

const afterIcon = await page.evaluate(async () => {
  const data = await (await fetch(location.pathname.replace("/p/", "/api/pages/"))).json();
  return {
    icon: data.page.icon,
    bigSvg: document.querySelectorAll(".group\\/icon svg").length,
  };
});
console.log("icon count:", iconCount, "after pick:", JSON.stringify(afterIcon));

/* reset icon */
await fetch(`${base}/api/pages/${target.id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ icon: null }),
});

/* cover gallery pick */
await page.reload({ waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.mouse.move(titleBox.x + 40, titleBox.y + 10);
await new Promise((r) => setTimeout(r, 250));
await page.evaluate(() => {
  const row = document.querySelector(".group\\/head > div.h-7");
  [...row.querySelectorAll("button")].find((b) => b.textContent.includes("封面"))?.click();
});
await new Promise((r) => setTimeout(r, 400));
const swatches = await page.evaluate(
  () => document.querySelectorAll('[role="dialog"] .grid button').length,
);
await page.evaluate(() => {
  document.querySelector('[role="dialog"] .grid button')?.click();
});
await new Promise((r) => setTimeout(r, 800));
const coverInfo = await page.evaluate(async () => {
  const data = await (await fetch(location.pathname.replace("/p/", "/api/pages/"))).json();
  const el = Array.from(document.querySelectorAll("div")).find((n) =>
    String(n.className).includes("group/cover"),
  );
  return {
    cover: data.page.cover,
    height: el ? Math.round(el.getBoundingClientRect().height) : null,
  };
});
console.log("swatches:", swatches, "cover:", JSON.stringify(coverInfo));

/* restore: remove cover */
await fetch(`${base}/api/pages/${target.id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ cover: null, coverY: 50 }),
});

await browser.close();
