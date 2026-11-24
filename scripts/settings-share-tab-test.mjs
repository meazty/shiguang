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
await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
const nav = await page.evaluate(() =>
  [...document.querySelectorAll("button")]
    .map((b) => b.textContent.trim())
    .filter((t) => ["空间管理", "工作空间", "分享", "数据", "回收站"].includes(t)),
);
console.log("nav:", JSON.stringify(nav));

await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "分享")?.click();
});
await new Promise((r) => setTimeout(r, 600));
console.log(
  "shares tab:",
  JSON.stringify(
    await page.evaluate(() => ({
      heading: document.body.innerText.includes("已分享的页面"),
      view: [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "查看"),
    })),
  ),
);
await page.screenshot({ path: "shots/settings-shares-tab.png" });

await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "空间管理")?.click();
});
await new Promise((r) => setTimeout(r, 600));
console.log(
  "workspace tab:",
  JSON.stringify(
    await page.evaluate(() => ({
      textarea: document.querySelectorAll("textarea").length,
      switchLabel: [...document.querySelectorAll("span")].some((s) => s.textContent === "切换"),
    })),
  ),
);
await page.screenshot({ path: "shots/settings-workspace-v2.png" });
await browser.close();
