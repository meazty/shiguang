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
await page.evaluate(() => document.querySelector('button[title="设置"]')?.click());
await new Promise((r) => setTimeout(r, 400));
await page.evaluate(() => {
  [...document.querySelectorAll('[role="dialog"] nav button')]
    .find((button) => button.textContent?.trim() === "页面回收")
    ?.click();
});
await new Promise((r) => setTimeout(r, 900));
console.log(
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
    return {
      clear: [...(dialog?.querySelectorAll("button") ?? [])]
        .map((button) => button.textContent?.trim())
        .find((text) => text?.startsWith("清空回收站")),
      checkboxes: dialog?.querySelectorAll('input[type="checkbox"]').length,
      rows: dialog?.innerText.includes("改名后的页面"),
    };
  }),
);
await page.screenshot({ path: "shots/trash-clear.png" });
await browser.close();
