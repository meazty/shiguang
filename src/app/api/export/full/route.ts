import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { accountForRequestAsync } from "@/lib/accounts";
import { getUploadsDir } from "@/lib/db";
import { visiblePagesAsync } from "@/lib/isolation";
import { blocksToMarkdown } from "@/lib/markdown";
import { asyncGetDoc, asyncListPages } from "@/lib/pages-async";
import {
  databaseBlocksInDoc,
  exportDatabase,
} from "@/lib/database-transfer";
import {
  getObject,
  listObjects,
  readStorageConfigAsync,
  s3Ready,
} from "@/lib/s3";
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

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  const pages = account
    ? await visiblePagesAsync(account, true)
    : await asyncListPages(undefined, true);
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
      archivedAt: page.archivedAt,
      createdAt: page.createdAt,
      updatedAt: page.updatedAt,
      markdown: `pages/${fileBase}.md`,
      document: doc ? `documents/${fileBase}.json` : null,
    };
  }));

  const databases: Array<Record<string, unknown>> = [];
  const seenDatabases = new Set<string>();
  for (const page of pages) {
    const doc = await asyncGetDoc(page.id);
    for (const block of databaseBlocksInDoc(doc)) {
      if (seenDatabases.has(block.databaseId)) continue;
      seenDatabases.add(block.databaseId);
      const payload = await exportDatabase(block.databaseId);
      if (!payload) continue;
      const file = `databases/${safeName(
        payload.database.title,
        "database",
      )}-${block.databaseId.slice(0, 8)}.json`;
      entries.push({
        name: file,
        data: Buffer.from(JSON.stringify(payload, null, 2), "utf8"),
      });
      databases.push({
        id: block.databaseId,
        pageId: page.id,
        title: payload.database.title,
        file,
      });
    }
  }

  entries.push({
    name: "metadata.json",
    data: Buffer.from(
      JSON.stringify(
        {
          app: "拾光 · Gatherlight",
          exportedAt: new Date().toISOString(),
          pages: metadata,
          databases,
        },
        null,
        2,
      ),
      "utf8",
    ),
  });

  const scope = account && account.role !== "owner" ? account.id : undefined;
  const config = await readStorageConfigAsync(scope);
  try {
    if (s3Ready(config)) {
      const objects = await listObjects(
        scope ? `accounts/${scope}/` : "accounts/",
        500,
        config,
      );
      for (const [index, object] of objects.entries()) {
        const objectData = await getObject(object.key, config);
        if (!objectData) continue;
        const name = safeName(
          object.key.split("/").pop() ?? `file-${index}`,
          `file-${index}`,
        );
        entries.push({
          name: `attachments/${String(index + 1).padStart(3, "0")}-${name}`,
          data: objectData.body,
        });
      }
    } else {
      const dir = getUploadsDir(account?.id);
      const names = (
        await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
      )
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name);
      for (const [index, name] of names.entries()) {
        try {
          const body = await fs.readFile(path.join(dir, name));
          entries.push({
            name: `attachments/${String(index + 1).padStart(3, "0")}-${safeName(name, `file-${index}`)}`,
            data: body,
          });
        } catch {
          /* skip unreadable file */
        }
      }
    }
  } catch {
    entries.push({
      name: "attachments/README.txt",
      data: Buffer.from(
        "附件导出失败。页面 Markdown 与文档 JSON 仍已写入，请检查存储配置后重试。",
        "utf8",
      ),
    });
  }

  const zip = createZip(entries);
  const filename = `shiguang-export-${new Date()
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
