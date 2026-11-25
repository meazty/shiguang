import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "彻底删除测试页",
      workspaceId: workspaces.activeId,
    }),
  })
).json();
const testPageId = created.page.id;
await fetch(`${base}/api/pages/${testPageId}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ archived: true }),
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
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "页面回收")
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "移入回收站")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "cleanup confirm:",
  await page.evaluate(() => ({
    titles: [...document.querySelectorAll('[role="dialog"] h2')].map(
      (node) => node.textContent,
    ),
    hasNative: Boolean(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "确定",
      ),
    ),
  })),
);
await page.screenshot({ path: "shots/custom-confirm.png" });
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "取消")
    ?.click();
});
await new Promise((r) => setTimeout(r, 300));

await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "查看")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  "trash has test page:",
  await page.evaluate(() => document.body.innerText.includes("彻底删除测试页")),
);
await page.evaluate(() => {
  const row = [...document.querySelectorAll("div")].find(
    (node) =>
      node.textContent?.includes("彻底删除测试页") &&
      [...node.querySelectorAll("button")].some(
        (button) => button.textContent === "彻底删除",
      ),
  );
  [...(row?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent === "彻底删除")
    ?.click();
});
await new Promise((r) => setTimeout(r, 400));
console.log(
  "purge confirm:",
  await page.evaluate(() => ({
    titles: [...document.querySelectorAll('[role="dialog"] h2')].map(
      (node) => node.textContent,
    ),
  })),
);
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent === "彻底删除")
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
const check = await fetch(`${base}/api/pages/${testPageId}`);
console.log("purged status:", check.status);
await browser.close();
