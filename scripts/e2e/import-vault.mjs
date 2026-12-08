// Obsidian 仓库 ZIP 导入：frontmatter 标题/标签、双链降级、附件嵌入与目录过滤。
import net from "node:net";
import {
  installOwner,
  login,
  makeChecker,
  req,
  sleep,
  startServer,
  tempDb,
} from "./harness.mjs";
import { createZip } from "../../src/lib/zip.ts";

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

const checker = makeChecker();
const db = tempDb();
const port = await freePort();
let server;

const png = Buffer.concat([
  Buffer.from("89504e470d0a1a0a", "hex"),
  Buffer.from("vault"),
]);

try {
  server = await startServer({ dbPath: db.dbPath, port });
  const base = server.base;

  const install = await installOwner(base, {
    username: "e2e",
    password: "E2e-pass-123",
    displayName: "E2E Owner",
  });
  checker.check("安装管理员", install.status === 200, `status=${install.status}`);
  const auth = await login(base, "e2e", "E2e-pass-123");
  checker.check("登录", auth.ok, `status=${auth.status}`);
  const headers = { cookie: auth.pair };

  const zip = createZip([
    { name: ".obsidian/app.json", data: Buffer.from("{}") },
    { name: ".trash/旧笔记.md", data: Buffer.from("# 旧笔记") },
    { name: "__MACOSX/._x.md", data: Buffer.from("meta") },
    {
      name: "Notes/灵感.md",
      data: Buffer.from(
        [
          "---",
          'title: "灵感标题"',
          "tags: [idea, quick]",
          "---",
          "# 灵感",
          "",
          "正文 [[Project Alpha]]",
          "",
          "![[attachments/pic.png|封面]]",
        ].join("\n"),
      ),
    },
    {
      name: "Notes/Project Alpha.md",
      data: Buffer.from("# Project Alpha\n目标正文"),
    },
    { name: "attachments/pic.png", data: png },
  ]);

  const form = new FormData();
  form.append("file", new Blob([zip], { type: "application/zip" }), "vault.zip");
  const imported = await fetch(`${base}/api/export/import`, {
    method: "POST",
    headers,
    body: form,
  });
  const importedBody = await imported.json().catch(() => null);
  checker.check(
    "导入 Obsidian 仓库 ZIP",
    imported.status === 200 &&
      importedBody?.imported === 2 &&
      importedBody?.attachments === 1,
    `status=${imported.status} ${JSON.stringify(importedBody)}`,
  );

  const list = await req(base, "/api/pages", { headers });
  const pages = list.json()?.pages ?? [];
  const byTitle = (title) => pages.find((page) => page.title === title);
  const note = byTitle("灵感标题");
  const folder = byTitle("Notes");
  checker.check(
    "frontmatter 标题覆盖首行标题",
    list.status === 200 && Boolean(note) && Boolean(folder),
    `pages=${pages.map((page) => page.title).join(",")}`,
  );
  checker.check(
    "frontmatter 标签写入页面",
    Array.isArray(note?.tags) &&
      note.tags.includes("idea") &&
      note.tags.includes("quick"),
    `tags=${JSON.stringify(note?.tags)}`,
  );
  checker.check(
    "目录层级保留为父页面",
    Boolean(note?.parentId) && note.parentId === folder?.id,
    `parent=${note?.parentId} folder=${folder?.id}`,
  );
  checker.check(
    "跳过 .obsidian/.trash/__MACOSX",
    !pages.some((page) =>
      [".obsidian", ".trash", "__MACOSX", "旧笔记"].includes(page.title),
    ),
    `pages=${pages.map((page) => page.title).join(",")}`,
  );

  const doc = await req(base, `/api/pages/${note?.id}/doc`, { headers });
  let blocks = [];
  try {
    blocks = JSON.parse(doc.json()?.doc ?? "[]");
  } catch {
    blocks = [];
  }
  const text = JSON.stringify(blocks);
  const image = blocks.find((block) => block.type === "image");
  checker.check(
    "双链降级为可读文本",
    doc.status === 200 && text.includes("Project Alpha") && !text.includes("[["),
  );
  checker.check(
    "附件嵌入转换为图片块",
    Boolean(image?.props?.url?.startsWith("/api/files/")),
    `url=${image?.props?.url ?? "none"}`,
  );
  if (image?.props?.url) {
    const asset = await fetch(`${base}${image.props.url}`, { headers });
    const body = Buffer.from(await asset.arrayBuffer());
    checker.check(
      "嵌入附件可回读",
      asset.status === 200 && body.equals(png),
      `status=${asset.status} bytes=${body.length}`,
    );
  }
} finally {
  server?.stop();
  await sleep(400);
  db.cleanup();
}

checker.summary();
process.exit(checker.failed() ? 1 : 0);
