import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3211";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  protocolTimeout: 30000,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200)));

const pages = await (await fetch(base + "/api/pages")).json();
const main = pages.pages.find((p) => p.title.includes("安放")) ?? pages.pages[0];

await page.goto(`${base}/p/${main.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));

await page.click('[title="分享"]');
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: "shots/share-dialog.png" });
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 400));

// 用接口写入一条评论，避免改动正文内容
await fetch(`${base}/api/pages/${main.id}/comments`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    body: "这句可以再具体一点，补一个自己的例子。",
    anchorText: "写作不是记录思考，写作就是思考本身。",
  }),
});

await page.reload({ waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));
await page.click('[title="评论"]');
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "shots/comments.png" });

await browser.close();
