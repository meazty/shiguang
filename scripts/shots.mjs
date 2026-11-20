import puppeteer from "puppeteer-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3210";
const CHROME = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
fs.mkdirSync("shots", { recursive: true });

async function api(path, init) {
  const res = await fetch(BASE + path, init);
  return res.json();
}

async function createPage(title, icon) {
  const data = await api("/api/pages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title, icon }),
  });
  return data.page;
}

function save(pageId, doc) {
  return api(`/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ doc }),
  });
}

const t = (text, styles = {}) => ({ type: "text", text, styles });

const p = (id, content, extra = {}) => ({
  id,
  type: "paragraph",
  props: {},
  content,
  children: [],
  ...extra,
});

// 让脚本可重复运行：先清掉上次生成的示例页面
const existing = await api("/api/pages");
for (const page of existing.pages) {
  if (
    ["产品方向", "把想法安放在安静的地方", "自动保存测试", "UI 检查", "暗色菜单"].includes(
      page.title,
    )
  ) {
    await fetch(`${BASE}/api/pages/${page.id}`, { method: "DELETE" });
  }
}


const target = await createPage("产品方向", "📌");
await save(target.id, [
  p("t1", [t("把散落的想法收拢成一条主线：先服务好一个人，再服务一群人。")]),
  {
    id: "t2",
    type: "heading",
    props: { level: 2 },
    content: [t("待验证的假设")],
    children: [],
  },
  {
    id: "t3",
    type: "bulletListItem",
    props: {},
    content: [t("每天打开笔记的人，最在意的是「快速记下」而不是「整理得漂亮」。")],
    children: [],
  },
  {
    id: "t4",
    type: "bulletListItem",
    props: {},
    content: [t("双链的价值在第三周才显现，所以第一周要降低输入摩擦。")],
    children: [],
  },
]);

const main = await createPage("把想法安放在安静的地方", "🌿");
const mainDoc = [
  p("b0", [
    t(
      "这是一个区块编辑器：每一段、每个标题、每条清单都是独立的块，可以拖拽、嵌套、引用。",
    ),
  ]),
  {
    id: "b0c",
    type: "callout",
    props: { emoji: "💡", variant: "info" },
    content: [
      t(
        "把鼠标移到任意段落左侧，会出现块手柄：拖动可以排序，点击可以复制、转换或删除。",
      ),
    ],
    children: [],
  },
  {
    id: "b1",
    type: "heading",
    props: { level: 2 },
    content: [t("今天要做的三件事")],
    children: [],
  },
  {
    id: "b2",
    type: "bulletListItem",
    props: {},
    content: [t("整理上周的会议笔记")],
    children: [],
  },
  {
    id: "b3",
    type: "bulletListItem",
    props: {},
    content: [t("给 ")],
    children: [],
  },
  {
    id: "b4",
    type: "bulletListItem",
    props: {},
    content: [t("把这周的观察写成一页，链接到 ")],
    children: [],
  },
  {
    id: "b5",
    type: "quote",
    props: {},
    content: [t("写作不是记录思考，写作就是思考本身。", { italic: true })],
    children: [],
  },
  {
    id: "b6",
    type: "codeBlock",
    props: { language: "ts" },
    content: [
      t('const note = await lumen.page.create({\n  title: "无标题",\n  parent: "日记",\n});'),
    ],
    children: [],
  },
];

// 在两条清单里嵌入页面链接（演示双链 chip）
for (const blockId of ["b3", "b4"]) {
  const block = mainDoc.find((item) => item.id === blockId);
  block?.content.push({
    type: "pageLink",
    props: { pageId: target.id, title: "产品方向" },
  });
}
await save(main.id, mainDoc);
await api(`/api/pages/${main.id}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ cover: "mist" }),
});

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-color-profile=srgb"],
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
});
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

await page.goto(`${BASE}/p/${main.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: "shots/editor-light.png" });

await page.evaluate(() => {
  localStorage.setItem("lumen-theme", "dark");
  document.documentElement.classList.add("dark");
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: "shots/editor-dark.png" });

// 反向链接
await page.evaluate(() => {
  localStorage.setItem("lumen-theme", "light");
  document.documentElement.classList.remove("dark");
});
await page.goto(`${BASE}/p/${target.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: "shots/backlinks.png" });

// 首页
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: "shots/home-light.png" });

// 分享页
const share = await api(`/api/pages/${main.id}/share`, { method: "POST" });
await page.goto(`${BASE}/s/${share.share.token}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: "shots/share.png" });

// 命令面板
await page.goto(`${BASE}/p/${main.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1500));
await page.click("header");
await page.keyboard.down("Control");
await page.keyboard.press("KeyK");
await page.keyboard.up("Control");
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: "shots/palette.png" });

// 输入 + 自动保存（用独立的草稿页，避免污染示例内容）
const scratch = await createPage("自动保存测试", "🧪");
await page.goto(`${BASE}/p/${scratch.id}`, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));
await page.click(".bn-editor");
await page.keyboard.type("自动保存验证：这行字是键盘输入的。");
await new Promise((r) => setTimeout(r, 1600));
const saved = await api(`/api/pages/${scratch.id}/doc`);
const persisted = (saved.doc || "").includes("自动保存验证");
console.log(persisted ? "PASS 输入内容已自动保存" : "FAIL 自动保存未生效");

await fetch(`${BASE}/api/pages/${scratch.id}`, { method: "DELETE" });

console.log(errors.length ? `BROWSER ERRORS:\n${errors.join("\n")}` : "PASS 无浏览器报错");
console.log(`main=${main.id} target=${target.id}`);
await browser.close();
