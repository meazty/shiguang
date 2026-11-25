import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const put = await fetch(`${base}/api/ai/config`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    enabled: true,
    baseUrl: "http://127.0.0.1:3299/v1",
    model: "mock-model",
    apiKey: "test-key",
  }),
});
console.log("config put:", put.status, await put.text());
console.log(
  "config get:",
  await (await fetch(`${base}/api/ai/config`)).json(),
);
const test = await fetch(`${base}/api/ai/test`, { method: "POST" });
console.log("test:", test.status, await test.text());
const review = await fetch(`${base}/api/ai/review`, { method: "POST" });
console.log("review:", review.status, await review.text());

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
await page.screenshot({ path: "shots/home-tabs-icons.png" });

await page.goto(`${base}/review`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent?.includes("生成 AI 回顾"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 900));
console.log(
  "AI text:",
  await page.evaluate(() =>
    document.body.innerText.includes("今天主要在打磨块样式"),
  ),
);
await page.screenshot({ path: "shots/review-ai.png" });

await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "AI")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/ai-settings.png" });
await browser.close();

await fetch(`${base}/api/ai/config`, { method: "DELETE" });
