import puppeteer from "puppeteer-core";

const base = "http://localhost:3210";
const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "AI 斜杠测试",
      workspaceId: workspaces.activeId,
    }),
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
            text: "今天在整理块样式和通知提醒，明天需要继续完善 AI 菜单，并检查表格边框。",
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
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/p/${pageId}`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1000));
await page.click(".bn-editor");
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.keyboard.type("/");
await new Promise((r) => setTimeout(r, 600));
console.log(
  "groups:",
  await page.evaluate(() =>
    [...document.querySelectorAll(".lm-menu-group-label")].map(
      (node) => node.textContent,
    ),
  ),
);
console.log(
  "AI items:",
  await page.evaluate(() =>
    [...document.querySelectorAll(".lm-menu-group")]
      .find((group) => group.querySelector(".lm-menu-group-label")?.textContent === "AI")
      ?.textContent,
  ),
);
await page.screenshot({ path: "shots/slash-ai-menu.png" });

await page.evaluate(() => {
  [...document.querySelectorAll(".lm-menu-item")]
    .find((item) => item.textContent?.trim() === "总结")
    ?.click();
});
await new Promise((r) => setTimeout(r, 3500));
console.log(
  "dialog:",
  await page.evaluate(() => ({
    title: [...document.querySelectorAll('[role="dialog"] h2')].map((n) => n.textContent),
    text: document.body.innerText.includes("AI 生成结果"),
    error: document.body.innerText.includes("AI 没有返回内容"),
  })),
);
await page.screenshot({ path: "shots/ai-slash-result.png" });
await browser.close();
await fetch(`${base}/api/pages/${pageId}`, { method: "DELETE" });
