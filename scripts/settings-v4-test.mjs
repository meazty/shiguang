import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
await page.evaluateOnNewDocument(() => {
  localStorage.setItem(
    "lumen-settings",
    JSON.stringify({ radiusControl: "none", radiusCard: "large" }),
  );
});
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  "nav:",
  JSON.stringify(
    await page.evaluate(() =>
      [...document.querySelectorAll('[role="dialog"] nav button')].map((b) =>
        b.textContent?.trim(),
      ),
    ),
  ),
);

await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.includes("账户"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "account has security:",
  await page.evaluate(() => document.body.innerText.includes("访问保护")),
);

await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.includes("通用"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "workspace:",
  JSON.stringify(
    await page.evaluate(() => ({
      heading: document.querySelector("h1")?.textContent,
      deleteButtons: document.querySelectorAll('button[title="删除空间"]').length,
    })),
  ),
);

await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.trim() === "附件")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log("attachments heading:", await page.evaluate(() => document.querySelector("h1")?.textContent));

await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.trim() === "存储")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  "radius:",
  await page.evaluate(() => {
    const card = document.querySelector('[role="dialog"] .rounded-\\[var\\(--lm-radius-card\\)\\]');
    return card ? getComputedStyle(card).borderRadius : null;
  }),
);
await page.screenshot({ path: "shots/settings-v4.png" });
await browser.close();
