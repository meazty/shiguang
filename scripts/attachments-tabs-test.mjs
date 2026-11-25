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
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.trim() === "附件")
    ?.click();
});
await new Promise((r) => setTimeout(r, 1200));
console.log(
  "tabs:",
  JSON.stringify(
    await page.evaluate(() =>
      [...document.querySelectorAll('[role="dialog"] .border-b button')]
        .map((b) => b.textContent?.trim())
        .slice(0, 8),
    ),
  ),
);
async function clickTab(label) {
  await page.evaluate((value) => {
    [...document.querySelectorAll('[role="dialog"] button')]
      .find((b) => b.textContent?.trim().startsWith(value))
      ?.click();
  }, label);
  await new Promise((r) => setTimeout(r, 300));
  return page.evaluate(() => ({
    rows: [...document.querySelectorAll('[role="dialog"] .border-b.border-line')].length,
    text: document.body.innerText,
  }));
}
let state = await clickTab("视频");
console.log("video tab has mp4:", state.text.includes(".mp4"), "has txt:", state.text.includes(".txt"));
state = await clickTab("图片");
console.log("image empty:", state.text.includes("这个分类下还没有文件"));
state = await clickTab("文档");
console.log("document has txt:", state.text.includes(".txt"), "has log:", state.text.includes(".log"));
await page.screenshot({ path: "shots/attachments-tabs.png" });
await browser.close();
