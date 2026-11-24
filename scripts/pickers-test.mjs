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
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 160)));
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));

const title = await page.$(".page-title");
const titleBox = await title.boundingBox();
await page.mouse.move(titleBox.x + 40, titleBox.y + 10);
await new Promise((r) => setTimeout(r, 300));

await page.evaluate(() => {
  const row = document.querySelector(".group\\/head > div.h-7");
  [...row.querySelectorAll("button")].find((b) => b.textContent.includes("添加图标"))?.click();
});
await new Promise((r) => setTimeout(r, 700));

const iconPicker = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return null;
  return {
    tabs: [...dialog.querySelectorAll("button")].map((b) => b.textContent.trim()).filter((t) => ["表情符号", "图标", "上传", "移除"].includes(t)),
    emojiCount: dialog.querySelectorAll("button[title]").length,
    width: Math.round(dialog.getBoundingClientRect().width),
  };
});
console.log("icon picker:", JSON.stringify(iconPicker));
await page.screenshot({ path: "shots/icon-picker.png" });

/* icon tab */
await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  [...dialog.querySelectorAll("button")].find((b) => b.textContent.trim() === "图标")?.click();
});
await new Promise((r) => setTimeout(r, 300));
console.log(
  "icon tab count:",
  await page.evaluate(() => document.querySelectorAll('[role="dialog"] .grid button').length),
);
await page.screenshot({ path: "shots/icon-picker-icons.png" });
await page.keyboard.press("Escape");

/* cover picker */
await page.mouse.move(titleBox.x + 40, titleBox.y + 10);
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  const row = document.querySelector(".group\\/head > div.h-7");
  [...row.querySelectorAll("button")].find((b) => b.textContent.includes("封面"))?.click();
});
await new Promise((r) => setTimeout(r, 500));
const coverPicker = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return null;
  return {
    tabs: [...dialog.querySelectorAll("button")].map((b) => b.textContent.trim()).filter((t) => ["画廊", "上传", "链接", "移除"].includes(t)),
    swatches: dialog.querySelectorAll(".grid button").length,
    width: Math.round(dialog.getBoundingClientRect().width),
  };
});
console.log("cover picker:", JSON.stringify(coverPicker));
await page.screenshot({ path: "shots/cover-picker-tabs.png" });

/* cover height on page after closing */
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));
await page.goto(`${base}/p/c192b37a-beda-4ab1-94ae-6739ef810291`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log(
  "cover height:",
  await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll("div")).find((n) =>
      String(n.className).includes("group/cover"),
    );
    return el ? Math.round(el.getBoundingClientRect().height) : null;
  }),
);

await browser.close();
