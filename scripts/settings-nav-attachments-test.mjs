import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
const nav = await page.evaluate(() => {
  const titles = [...document.querySelectorAll("h3, p")].map((n) => n.textContent?.trim());
  return {
    groups: titles.filter((t) => ["账号", "工作空间", "数据", "功能", "关于"].includes(t)),
    items: [...document.querySelectorAll("button")].map((b) => b.textContent.trim()).filter((t) => ["偏好", "安全", "通知", "通用", "编辑器", "导入", "存储", "备份", "附件管理", "回收站", "AI", "分享", "关于拾光"].includes(t)),
  };
});
console.log("nav:", JSON.stringify(nav));
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "附件管理")?.click();
});
await new Promise((r) => setTimeout(r, 1200));
const attachments = await page.evaluate(() => ({
  rows: document.querySelectorAll(".rounded-\\[10px\\] .border-b").length,
  text: document.body.innerText.includes("来自 S3 存储"),
}));
console.log("attachments:", JSON.stringify(attachments));
await page.screenshot({ path: "shots/settings-attachments.png" });

await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "存储")?.click();
});
await new Promise((r) => setTimeout(r, 600));
console.log(
  "storage:",
  await page.evaluate(() => document.body.innerText.includes("存储与图库")),
);
await browser.close();

/* clean upload test artifacts */
const list = await (await fetch(`${base}/api/attachments`)).json();
for (const item of list.items ?? []) {
  if (
    item.key.includes("shiguang/uploads/") &&
    (item.key.endsWith(".mp4") || item.key.endsWith(".txt"))
  ) {
    await fetch(
      `${base}/api/attachments?key=${encodeURIComponent(item.key)}&name=${encodeURIComponent(item.name)}`,
      { method: "DELETE" },
    );
    console.log("deleted", item.name);
  }
}
