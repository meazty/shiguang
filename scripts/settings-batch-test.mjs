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

await page.screenshot({ path: "shots/settings-prefs-new.png" });
console.log(
  "prefs:",
  JSON.stringify(
    await page.evaluate(() => {
      const text = document.body.innerText;
      return {
        enter: text.includes("使用 Enter 键开始新的一行"),
        language: text.includes("语言与时间"),
        timezone: text.includes("时区"),
      };
    }),
  ),
);

await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent.trim() === "账号与安全")
    ?.click();
});
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "shots/settings-account.png" });
console.log(
  "account:",
  await page.evaluate(() => document.body.innerText.includes("访问密钥")),
);

await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "数据")?.click();
});
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .filter((b) => b.textContent.trim() === "查看")[0]
    ?.click();
});
await new Promise((r) => setTimeout(r, 800));
const shares = await page.evaluate(() => {
  const text = document.body.innerText;
  return {
    section: text.includes("分享页面"),
    rows: [...document.querySelectorAll("button")].filter((b) =>
      ["复制链接", "撤销"].includes(b.textContent.trim()),
    ).length,
  };
});
console.log("shares:", JSON.stringify(shares));
await page.screenshot({ path: "shots/settings-shares.png" });
await browser.close();
