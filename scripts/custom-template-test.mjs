import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto("http://localhost:3210/", { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));
await page.evaluate(() => {
  [...document.querySelectorAll("main button")]
    .find((button) => button.textContent?.includes("新建页面"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 700));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return {
      custom: dialog?.textContent?.includes("我的模板"),
      name: dialog?.textContent?.includes("模板测试"),
    };
  }),
);
await page.screenshot({ path: "shots/custom-templates.png" });
await page.evaluate(() => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  [...(dialog?.querySelectorAll("button") ?? [])]
    .find((button) => button.textContent?.includes("模板测试"))
    ?.click();
});
await new Promise((r) => setTimeout(r, 1200));
console.log(
  await page.evaluate(() => ({
    url: location.pathname,
    title: document.querySelector(".page-title")?.value,
    text: document.body.innerText.includes("模板测试标题"),
  })),
);
await browser.close();
