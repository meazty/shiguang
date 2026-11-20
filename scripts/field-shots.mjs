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

await page.click('[aria-label="设置"]');
await new Promise((r) => setTimeout(r, 500));

const buttons = await page.$$("button");
for (const button of buttons) {
  const text = await page.evaluate((el) => el.textContent, button);
  if (text?.includes("使用系统设置")) {
    await button.click();
    break;
  }
}
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "shots/field-select.png" });

// 关掉下拉与弹窗后重开，聚焦搜索框
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 400));
if (!(await page.$('[aria-label="关闭设置"]'))) {
  await page.click('[aria-label="设置"]');
  await new Promise((r) => setTimeout(r, 400));
}

const search = await page.$('input[placeholder="搜索设置"]');
if (search) {
  await page.click('input[placeholder="搜索设置"]');
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: "shots/field-input.png" });
}

await browser.close();
