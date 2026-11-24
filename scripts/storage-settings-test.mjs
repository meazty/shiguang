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
await page.goto(`${base}/p/${target.id}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));

await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent.includes("数据与回收站"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 1200));
const storage = await page.evaluate(() => {
  const text = document.body.innerText;
  const inputs = [...document.querySelectorAll('input')].map((i) => i.value);
  return {
    hasEndpoint: text.includes("rustfs.vado.top") || inputs.some((v) => v.includes("rustfs")),
    hasTest: [...document.querySelectorAll("button")].some((b) => b.textContent.includes("测试连接")),
    hasS3: text.includes("S3 兼容存储"),
    inputValues: inputs.filter((v) => v.includes("rustfs") || v === "images" || v === "fsadmin"),
  };
});
console.log("settings:", JSON.stringify(storage));
await page.screenshot({ path: "shots/settings-storage.png" });

await browser.close();
