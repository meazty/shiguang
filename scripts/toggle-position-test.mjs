import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const data = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "插入位置测试", workspaceId: data.activeId }),
  })
).json();
const pageId = created.page.id;
const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 700 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("第一行");
await page.keyboard.press("Enter");
await page.keyboard.type("/折叠");
await new Promise((r) => setTimeout(r, 400));
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 700));
const top = () =>
  page.evaluate(() =>
    [...document.querySelectorAll(".bn-editor > .bn-block-group > .bn-block-outer")].map(
      (outer) => ({
        type: outer.querySelector("[data-content-type]")?.getAttribute("data-content-type"),
        text: outer.querySelector(":scope > .bn-block > .bn-block-content")?.textContent,
        childCount: outer.querySelectorAll(":scope > .bn-block > .bn-block-group > .bn-block-outer").length,
      }),
    ),
  );
console.log("blocks after toggle:", await top());
await page.keyboard.type("折叠标题测试");
await new Promise((r) => setTimeout(r, 500));
console.log(
  "toggle summary:",
  await page.evaluate(() => document.querySelector(".lm-toggle")?.textContent),
);
console.log(
  "toggle placeholder visible:",
  await page.evaluate(() => {
    const body = document.querySelector(".lm-toggle-body .bn-inline-content");
    return body ? getComputedStyle(body, "::before").content : null;
  }),
);
await page.screenshot({ path: "shots/toggle-position.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
