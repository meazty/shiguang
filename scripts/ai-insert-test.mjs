import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "AI 插入测试", workspaceId: workspaces.activeId }),
  })
).json();
const pageId = created.page.id;
await fetch(`${base}/api/pages/${pageId}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    doc: [
      {
        id: crypto.randomUUID(),
        type: "paragraph",
        props: {},
        content: [
          {
            type: "text",
            text: "今天完成了通知中心和每日回顾，明天继续完善 AI 菜单和表格细节。",
            styles: {},
          },
        ],
        children: [],
      },
    ],
  }),
});

const browser = await puppeteer.launch({
  executablePath:
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1000));
await page.click(".bn-editor");
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  [...document.querySelectorAll(".lm-menu-item")]
    .find((item) => item.textContent?.trim() === "总结")
    ?.click();
});
await new Promise((r) => setTimeout(r, 3500));
await page.evaluate(() => {
  [...document.querySelectorAll("button")]
    .find((button) => button.textContent === "插入下方")
    ?.click();
});
await new Promise((r) => setTimeout(r, 1200));
console.log(
  await page.evaluate(() =>
    [...document.querySelectorAll(".bn-editor > .bn-block-group > .bn-block-outer")].map(
      (outer) => ({
        type: outer.querySelector("[data-content-type]")?.getAttribute("data-content-type"),
        text: outer.querySelector(".bn-inline-content")?.textContent,
      }),
    ),
  ),
);
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
