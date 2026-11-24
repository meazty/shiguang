import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const markdown = `# 40454 人员与资质授权 / 后 —— 接口契约（给 40453 前端）

## 0. 总览

| 归属服务 | 基础路径 | 用途 |
|---|---|---|
| res-track | \`/v1/staff_aptitude\` | 人员管理-【授权项目】双栏穿梭弹窗 |
| env-track | \`/v1/env_aptitude_item\` | 资质库主检人/复核人下拉数据源 |

- 所有接口 \`POST\`，登录态必带（继承 \`ServiceController\`，自动按 \`companyId\` 隔离）。
- 统一响应 \`RestResult<T>\`：\`{ "code": 200, "message": "...", "data": ... }\`，\`message\` 为可直接 toast 的提示。
- 授权主键关联规则：\`staff_info.contact_info\`（手机号） ↔ \`sys_user.mobile\`，保存授权时后端实时解析并落 \`user_id\`，**前端无需传入 user_id**。

## 1. 开关字典

- 名称/类型：\`人员资质授权是否启用\`，取值为 \`是\` / \`否\`（默认 \`否\`，各企业已初始化一行 \`否\`）。
- 前端如需控制入口显隐，请走既有字典接口按 \`type=人员资质授权是否启用\` 查询；\`是\` 时启用全部授权校验与列表过滤。

## 2. res: 人员管理-授权项目

### 2.1 左栏：可授权资质项目分页 \`POST /v1/staff_aptitude/page_aptitude\`

Query：\`page\`、\`rows\`（必填），\`staffId\`（可选，传入时**排除**该人员已授权项）。
`;

const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Markdown 粘贴测试", parentId: null }),
  })
).json();
const id = created.page.id;

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 200)));
page.on("console", (message) => {
  if (message.type() === "error") console.log("CONSOLE", message.text().slice(0, 200));
});
await page.goto(`${base}/p/${id}`, { waitUntil: "networkidle0" });
await page.waitForSelector(".bn-editor", { timeout: 20000 });
await new Promise((r) => setTimeout(r, 900));

await page.evaluate((text) => {
  const editor = document.querySelector(".bn-editor");
  editor.focus();
  const data = new DataTransfer();
  data.setData("text/plain", text);
  editor.dispatchEvent(
    new ClipboardEvent("paste", {
      clipboardData: data,
      bubbles: true,
      cancelable: true,
    }),
  );
}, markdown);
await new Promise((r) => setTimeout(r, 2500));

const doc = await page.evaluate(async (pageId) => {
  const data = await (await fetch(`/api/pages/${pageId}/doc`)).json();
  return JSON.parse(data.doc);
}, id);

function summarize(blocks, depth = 0) {
  const out = [];
  for (const block of blocks) {
    const content = Array.isArray(block.content)
      ? block.content.map((node) => node.text ?? "").join("")
      : `[${block.content?.type ?? "obj"}]`;
    out.push(`${"  ".repeat(depth)}${block.type} :: ${content.slice(0, 60)}`);
    if (block.children?.length) out.push(...summarize(block.children, depth + 1));
  }
  return out;
}

console.log("blocks:", doc.length);
console.log(summarize(doc).join("\n"));
await page.screenshot({ path: "shots/markdown-paste.png", fullPage: true });

await browser.close();
await fetch(`${base}/api/pages/${id}`, { method: "DELETE" });
