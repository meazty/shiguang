import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
console.log("brand text:", await page.evaluate(() => document.querySelector("aside")?.innerText.slice(0, 30)));

await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  "nav overflow:",
  await page.evaluate(() => {
    const nav = document.querySelector('[role="dialog"] nav');
    return nav ? { client: nav.clientHeight, scroll: nav.scrollHeight } : null;
  }),
);
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((b) => b.textContent?.trim() === "品牌")
    ?.click();
});
await new Promise((r) => setTimeout(r, 500));
console.log(
  "brand page:",
  await page.evaluate(() => ({
    heading: document.querySelector("h1")?.textContent,
    hasName: document.body.innerText.includes("应用名称"),
  })),
);
const inputs = await page.$$('[role="dialog"] input.lm-field');
if (inputs[0]) {
  await inputs[0].click({ clickCount: 3 });
  await page.keyboard.type("拾光测试");
}
if (inputs[1]) {
  await inputs[1].click({ clickCount: 3 });
  await page.keyboard.type("测试简介");
}
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] button')]
    .find((b) => b.textContent?.trim() === "保存")
    ?.click();
});
await new Promise((r) => setTimeout(r, 800));
console.log(
  "saved:",
  await page.evaluate(() => document.querySelector("h1")?.textContent),
  await page.evaluate(() => document.title),
);
await page.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 400));
console.log(
  "sidebar after save:",
  await page.evaluate(() => document.querySelector("aside")?.innerText.slice(0, 40)),
);
await page.screenshot({ path: "shots/app-brand.png" });

/* restore identity */
await fetch(`${base}/api/app-identity`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    name: "拾光",
    logo: null,
    description: "把散落的片刻收进一页纸",
  }),
});
await browser.close();
