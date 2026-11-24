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
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((resolve) => setTimeout(resolve, 800));

await page.click('[aria-label="设置"]');
await new Promise((resolve) => setTimeout(resolve, 500));
await page.evaluate(() => {
  const button = Array.from(document.querySelectorAll("button")).find((item) =>
    item.textContent?.includes("数据与回收站"),
  );
  button?.click();
});
await new Promise((resolve) => setTimeout(resolve, 800));
await page.screenshot({ path: "shots/settings-backup.png" });

const info = await page.evaluate(() => ({
  hasBackupSection: document.body.innerText.includes("自动备份"),
  hasRestore: document.body.innerText.includes("恢复"),
}));
console.log(JSON.stringify(info));
await browser.close();
