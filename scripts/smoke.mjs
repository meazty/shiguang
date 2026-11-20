import { DatabaseSync } from "node:sqlite";

const BASE = process.env.BASE_URL ?? "http://localhost:3210";

async function req(path, init) {
  const res = await fetch(BASE + path, init);
  const text = await res.text();
  return { status: res.status, text };
}

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
}

const home = await req("/");
check("首页 200", home.status === 200, `status=${home.status}`);
check("首页含标题", home.text.includes("写点什么") || home.text.includes("最近编辑"));

const create = await req("/api/pages", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ title: "目标页" }),
});
const created = JSON.parse(create.text);
check("创建页面", create.status === 201 && Boolean(created.page?.id), `id=${created.page?.id}`);

const pageId = created.page.id;
const page = await req(`/p/${pageId}`);
check("页面详情 200", page.status === 200, `status=${page.status}`);

const doc = [
  {
    id: "block-1",
    type: "paragraph",
    props: { textAlignment: "left", backgroundColor: "default", textColor: "default" },
    content: [{ type: "text", text: "这是一段自动化写入的正文。", styles: {} }],
    children: [],
  },
];
const save = await req(`/api/pages/${pageId}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ doc }),
});
check("保存文档", save.status === 200, `status=${save.status}`);

const second = await req("/api/pages", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ title: "来源页" }),
});
const sourceId = JSON.parse(second.text).page.id;

const linkedDoc = [
  {
    id: "block-a",
    type: "paragraph",
    props: { textAlignment: "left", backgroundColor: "default", textColor: "default" },
    content: [
      { type: "text", text: "参考 ", styles: {} },
      { type: "pageLink", props: { pageId, title: "目标页" } },
    ],
    children: [],
  },
];
const save2 = await req(`/api/pages/${sourceId}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ doc: linkedDoc }),
});
check("保存双链文档", save2.status === 200);

const dbPath =
  process.env.LUMEN_DB ??
  (process.platform === "win32" && process.env.LOCALAPPDATA
    ? `${process.env.LOCALAPPDATA}\\Lumen\\lumen.db`
    : `${process.env.HOME}/.local/share/lumen/lumen.db`);
const db = new DatabaseSync(dbPath);
const links = db.prepare("SELECT * FROM page_links").all();
check(
  "反向链接入库",
  links.some((l) => l.source_id === sourceId && l.target_id === pageId),
  JSON.stringify(links),
);

const search = await req("/api/search?q=目标");
check("搜索接口", search.status === 200 && search.text.includes("目标页"));

const share = await req(`/api/pages/${pageId}/share`, { method: "POST" });
const token = JSON.parse(share.text).share?.token;
check("创建分享", Boolean(token), token);

const shared = await req(`/s/${token}`);
check("分享页 200", shared.status === 200, `status=${shared.status}`);

const versions = await req(`/api/pages/${pageId}/versions`);
check("版本列表", versions.status === 200);

const comment = await req(`/api/pages/${pageId}/comments`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ body: "测试评论", blockId: "block-1", anchorText: "正文" }),
});
check("新增评论", comment.status === 201);

const daily = await fetch(BASE + "/daily", { redirect: "manual" });
check("今日笔记重定向", daily.status === 307 || daily.status === 308, `status=${daily.status}`);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
