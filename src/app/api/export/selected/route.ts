import { NextResponse } from "next/server";
import { blocksToMarkdown } from "@/lib/markdown";
import { asyncGetDoc } from "@/lib/pages-async";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";
import { createZip, type ZipEntry } from "@/lib/zip";

export const dynamic = "force-dynamic";

function safeName(value: string, fallback: string): string {
  const name = value
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return name || fallback;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    ids?: unknown;
  };
  const roots = Array.isArray(body.ids)
    ? body.ids
        .filter((id): id is string => typeof id === "string")
        .slice(0, 200)
    : [];
  if (roots.length === 0) {
    return NextResponse.json({ error: "没有选择页面" }, { status: 400 });
  }

  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const all = await visiblePagesAsync(account);
  const byParent = new Map<string | null, typeof all>();
  for (const page of all) {
    const list = byParent.get(page.parentId) ?? [];
    list.push(page);
    byParent.set(page.parentId, list);
  }
  const ids = new Set<string>();
  const visit = (id: string) => {
    if (ids.has(id)) return;
    const page = all.find((item) => item.id === id);
    if (!page) return;
    ids.add(id);
    for (const child of byParent.get(id) ?? []) visit(child.id);
  };
  for (const id of roots) visit(id);

  const pages = all.filter((page) => ids.has(page.id));
  if (pages.length === 0) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }

  const entries: ZipEntry[] = [];
  const seenNames = new Set<string>();
  const metadata = await Promise.all(pages.map(async (page, index) => {
    const doc = await asyncGetDoc(page.id);
    let markdown = "";
    try {
      markdown = doc ? blocksToMarkdown(JSON.parse(doc)) : "";
    } catch {
      markdown = "";
    }
    const base = safeName(page.title, "未命名");
    let fileBase = `${String(index + 1).padStart(3, "0")}-${base}`;
    while (seenNames.has(fileBase)) fileBase += "-x";
    seenNames.add(fileBase);

    entries.push({
      name: `pages/${fileBase}.md`,
      data: Buffer.from(
        `# ${page.title || "未命名"}\n\n${markdown}\n`,
        "utf8",
      ),
    });
    if (doc) {
      entries.push({
        name: `documents/${fileBase}.json`,
        data: Buffer.from(doc, "utf8"),
      });
    }
    return {
      id: page.id,
      title: page.title,
      parentId: page.parentId,
      workspaceId: page.workspaceId,
      icon: page.icon,
      cover: page.cover,
      tags: page.tags,
      createdAt: page.createdAt,
      updatedAt: page.updatedAt,
      markdown: `pages/${fileBase}.md`,
      document: doc ? `documents/${fileBase}.json` : null,
    };
  }));

  entries.push({
    name: "metadata.json",
    data: Buffer.from(
      JSON.stringify(
        {
          app: "拾光 · Gatherlight",
          exportedAt: new Date().toISOString(),
          scope: "selected",
          pages: metadata,
        },
        null,
        2,
      ),
      "utf8",
    ),
  });
  entries.push({
    name: "README.txt",
    data: Buffer.from(
      "这是拾光的选中页面导出。\n包含页面 Markdown、完整文档 JSON 与 metadata.json；附件请使用「导出全部」获取。\n",
      "utf8",
    ),
  });

  const zip = createZip(entries);
  const filename = `shiguang-selected-${new Date()
    .toISOString()
    .slice(0, 10)}.zip`;
  return new NextResponse(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
