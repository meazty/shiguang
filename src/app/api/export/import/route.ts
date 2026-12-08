import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { getUploadsDir } from "@/lib/db";
import { defaultWorkspaceForAsync } from "@/lib/isolation";
import { canEdit, roleForWorkspaceAsync } from "@/lib/permissions";
import {
  asyncCreatePage,
  asyncUpdatePage,
} from "@/lib/pages-async";
import { asyncSaveDoc } from "@/lib/pages-async-save";
import { readZip } from "@/lib/zip-read";
import { notionMarkdownToBlocks, titleFromMarkdown } from "@/lib/notion-import";
import {
  isIgnoredArchivePath,
  parseObsidianFrontmatter,
  replaceObsidianEmbeds,
  replaceObsidianWikilinks,
} from "@/lib/obsidian-import";
import {
  restoreDatabase,
  rewriteDatabaseIds,
  type DatabaseExportPayload,
} from "@/lib/database-transfer";

export const dynamic = "force-dynamic";

type ImportPage = {
  id: string;
  title: string;
  parentId: string | null;
  icon: string | null;
  cover: string | null;
  tags?: string[];
  document: string | null;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "无法解析上传内容" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少 ZIP 文件" }, { status: 400 });
  }
  if (file.size > 200 * 1024 * 1024) {
    return NextResponse.json({ error: "文件超过 200MB" }, { status: 413 });
  }

  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const workspace = await defaultWorkspaceForAsync(account);
  if (!canEdit(await roleForWorkspaceAsync(account, workspace?.id ?? null))) {
    return NextResponse.json({ error: "当前账号没有写入权限" }, { status: 403 });
  }
  const workspaceId = workspace?.id ?? null;
  const uploads = getUploadsDir(account?.id);
  await fs.mkdir(uploads, { recursive: true });

  let archive: Map<string, Buffer>;
  try {
    archive = readZip(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }

  const metadataEntry = archive.get("metadata.json");
  if (!metadataEntry) {
    const markdownFiles = [...archive.entries()].filter(
      ([name]) =>
        name.toLowerCase().endsWith(".md") &&
        !name.endsWith("/") &&
        !isIgnoredArchivePath(name),
    );
    if (markdownFiles.length === 0) {
      return NextResponse.json(
        { error: "ZIP 中没有 metadata.json 或 Markdown 文件" },
        { status: 400 },
      );
    }

    const folders = new Map<string, string>();
    const assets = new Map<string, string>();
    let attachmentCount = 0;
    for (const [name, data] of archive) {
      if (name.endsWith("/") || name.toLowerCase().endsWith(".md")) continue;
      if (isIgnoredArchivePath(name)) continue;
      const raw = path.basename(name);
      const extension = path.extname(raw).toLowerCase() || ".bin";
      const next = `imported-${crypto.randomUUID()}${extension}`;
      await fs.writeFile(path.join(uploads, next), data);
      assets.set(raw, `/api/files/${next}`);
      assets.set(name, `/api/files/${next}`);
      attachmentCount += 1;
    }
    let imported = 0;
    for (const [name, data] of markdownFiles.sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      const parts = name.split("/").filter(Boolean);
      const file = parts.pop() ?? "未命名.md";
      let parentId: string | null = null;
      let folderPath = "";
      for (const folder of parts) {
        folderPath = folderPath ? `${folderPath}/${folder}` : folder;
        let id = folders.get(folderPath);
        if (!id) {
          id = (await asyncCreatePage({ title: folder || "未命名", workspaceId }))
            .id;
          folders.set(folderPath, id);
        }
        parentId = id;
      }
      const front = parseObsidianFrontmatter(data.toString("utf8"));
      let markdown = replaceObsidianEmbeds(front.body, assets);
      markdown = replaceObsidianWikilinks(markdown);
      for (const [original, url] of assets) {
        markdown = markdown.split(original).join(url);
      }
      const title =
        front.title ?? titleFromMarkdown(markdown, file.replace(/\.md$/i, ""));
      const page = await asyncCreatePage({ title, parentId, workspaceId });
      await asyncSaveDoc(
        page.id,
        JSON.stringify(notionMarkdownToBlocks(markdown)),
        { force: true },
      );
      if (front.tags.length > 0) {
        await asyncUpdatePage(page.id, { tags: front.tags });
      }
      imported += 1;
    }
    return NextResponse.json({ ok: true, imported, attachments: attachmentCount });
  }

  let pages: ImportPage[] = [];
  let exportedDatabases: Array<{
    id: string;
    pageId: string;
    file: string;
  }> = [];
  try {
    const metadata = JSON.parse(metadataEntry.toString("utf8")) as {
      pages?: ImportPage[];
      databases?: Array<{ id: string; pageId: string; file: string }>;
    };
    pages = Array.isArray(metadata.pages) ? metadata.pages : [];
    exportedDatabases = Array.isArray(metadata.databases)
      ? metadata.databases.filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.file === "string",
        )
      : [];
  } catch {
    return NextResponse.json(
      { error: "metadata.json 格式不正确" },
      { status: 400 },
    );
  }

  const rewrite = new Map<string, string>();
  let attachmentCount = 0;
  for (const [name, data] of archive) {
    if (!name.startsWith("attachments/") || name.endsWith("/")) continue;
    const raw = path.basename(name);
    const original = raw.replace(/^\d{3}-/, "");
    const extension = path.extname(original).toLowerCase() || ".bin";
    const next = `imported-${crypto.randomUUID()}${extension}`;
    await fs.writeFile(path.join(uploads, next), data);
    rewrite.set(original, next);
    attachmentCount += 1;
  }

  function remap(value: string | null): string | null {
    if (!value) return value;
    let next = value;
    for (const [original, name] of rewrite) {
      const escaped = escapeRegExp(original);
      next = next
        .replace(
          new RegExp(`/api/files/s3/[^"'\\s]*${escaped}`, "g"),
          `/api/files/${name}`,
        )
        .replace(new RegExp(`/api/files/${escaped}`, "g"), `/api/files/${name}`)
        .replace(new RegExp(escaped, "g"), name);
    }
    return next;
  }

  const known = new Set(pages.map((page) => page.id));
  const created = new Map<string, string>();
  const pending = [...pages];
  let imported = 0;

  while (pending.length > 0) {
    let progressed = false;
    for (let index = 0; index < pending.length; index += 1) {
      const page = pending[index];
      const parentId =
        page.parentId && known.has(page.parentId)
          ? (created.get(page.parentId) ?? null)
          : null;
      if (page.parentId && known.has(page.parentId) && !parentId) continue;

      const nextPage = await asyncCreatePage({
        title: page.title ?? "未命名",
        parentId,
        icon: remap(page.icon),
        workspaceId,
      });
      const cover = remap(page.cover);
      if (cover) await asyncUpdatePage(nextPage.id, { cover });

      const documentEntry = page.document
        ? archive.get(page.document)
        : undefined;
      if (documentEntry) {
        await asyncSaveDoc(
          nextPage.id,
          remap(documentEntry.toString("utf8")) ?? "[]",
          { force: true },
        );
      }

      created.set(page.id, nextPage.id);
      pending.splice(index, 1);
      index -= 1;
      imported += 1;
      progressed = true;
    }

    if (!progressed) {
      for (const page of pending) {
        const nextPage = await asyncCreatePage({
          title: page.title ?? "未命名",
          workspaceId,
        });
        created.set(page.id, nextPage.id);
        const documentEntry = page.document
          ? archive.get(page.document)
          : undefined;
        if (documentEntry) {
          await asyncSaveDoc(
            nextPage.id,
            remap(documentEntry.toString("utf8")) ?? "[]",
            { force: true },
          );
        }
        imported += 1;
      }
      break;
    }
  }

  const databaseMap = new Map<string, string>();
  for (const entry of exportedDatabases) {
    const nextPageId = created.get(entry.pageId);
    const file = archive.get(entry.file);
    if (!nextPageId || !file) continue;
    try {
      const payload = JSON.parse(
        file.toString("utf8"),
      ) as DatabaseExportPayload;
      if (payload.format !== "shiguang-database") continue;
      const nextId = await restoreDatabase(payload, nextPageId);
      if (nextId) databaseMap.set(entry.id, nextId);
    } catch {
      /* skip malformed database */
    }
  }

  if (databaseMap.size > 0) {
    for (const page of pages) {
      const nextPageId = created.get(page.id);
      const documentEntry = page.document
        ? archive.get(page.document)
        : undefined;
      if (!nextPageId || !documentEntry) continue;
      const doc = rewriteDatabaseIds(
        remap(documentEntry.toString("utf8")) ?? "[]",
        databaseMap,
      );
      await asyncSaveDoc(nextPageId, doc, { force: true });
    }
  }

  return NextResponse.json({
    imported,
    attachments: attachmentCount,
    databases: databaseMap.size,
  });
}
