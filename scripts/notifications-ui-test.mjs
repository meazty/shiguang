import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
await fetch(`${base}/api/notifications`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ test: true }),
});

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));
console.log(
  "bell:",
  await page.evaluate(() => Boolean(document.querySelector("[data-notification-bell]"))),
);
await page.click("[data-notification-bell]");
await new Promise((r) => setTimeout(r, 500));
console.log(
  "center:",
  await page.evaluate(() => document.body.innerText.includes("测试通知")),
);
await page.screenshot({ path: "shots/notification-center.png" });
await page.evaluate(() => {
  document.querySelector(".fixed.inset-0.z-40")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});

await page.goto(`${base}/p/1ee89246-7ec1-4738-9e7c-f00171b08434`, {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 1000));
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.title === "更多")?.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("提醒我"))?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "dialog:",
  await page.evaluate(() => document.body.innerText.includes("到点后会在右上角通知中心提醒")),
);
await page.screenshot({ path: "shots/reminder-dialog.png" });
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent === "1 小时后")?.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent === "设置提醒")?.click();
});
await new Promise((r) => setTimeout(r, 800));
const list = await (await fetch(`${base}/api/notifications`)).json();
console.log(
  "reminders:",
  list.items.map((item) => ({ title: item.title, pageId: item.pageId })),
);

await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.trim() === "通知")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "shots/notification-settings.png" });
await browser.close();

for (const item of list.items) {
  await fetch(`${base}/api/notifications/${item.id}`, { method: "DELETE" });
}
