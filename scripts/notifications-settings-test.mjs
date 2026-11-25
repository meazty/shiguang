import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
for (const item of (await (await fetch(`${base}/api/notifications`)).json()).items) {
  await fetch(`${base}/api/notifications/${item.id}`, { method: "DELETE" });
}

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.trim() === "通知")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "settings:",
  await page.evaluate(() => document.body.innerText.includes("发送测试通知")),
);
await page.evaluate(() => {
  [...document.querySelectorAll('button')].find((b) => b.textContent === "发送测试")?.click();
});
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: "shots/notification-settings.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));
console.log(
  "badge:",
  await page.evaluate(() => document.querySelector("[data-notification-bell]")?.textContent),
);
await page.click("[data-notification-bell]");
await new Promise((r) => setTimeout(r, 400));
console.log(
  "center test:",
  await page.evaluate(() => document.body.innerText.includes("测试通知")),
);
await page.screenshot({ path: "shots/notification-center.png" });
await browser.close();

for (const item of (await (await fetch(`${base}/api/notifications`)).json()).items) {
  await fetch(`${base}/api/notifications/${item.id}`, { method: "DELETE" });
}
