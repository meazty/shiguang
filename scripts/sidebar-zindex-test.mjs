import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto("http://localhost:3210/p/1ee89246-7ec1-4738-9e7c-f00171b08434", {
  waitUntil: "networkidle0",
});
await new Promise((r) => setTimeout(r, 900));
await page.evaluate(() => {
  document.querySelector('button[title="设置"]')?.click();
});
await new Promise((r) => setTimeout(r, 500));
const tab = await page.$(".sidebar-edge-tab");
const box = await tab.boundingBox();
const hit = await page.evaluate(
  ({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return {
      tag: el?.tagName,
      className:
        typeof el?.className === "string" ? el.className : el?.className?.baseVal,
      inDialog: Boolean(el?.closest('[role="dialog"]')),
    };
  },
  { x: box.x + box.width / 2, y: box.y + box.height / 2 },
);
console.log("hit:", hit);
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await new Promise((r) => setTimeout(r, 400));
console.log(
  "state:",
  await page.evaluate(() => ({
    dialog: Boolean(document.querySelector('[role="dialog"]')),
    shellWidth: Math.round(
      document.querySelector(".sidebar-shell")?.getBoundingClientRect().width ?? 0,
    ),
    tabLabel: document
      .querySelector(".sidebar-edge-tab")
      ?.getAttribute("aria-label"),
  })),
);
await browser.close();
