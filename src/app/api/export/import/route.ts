import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsDir } from "@/lib/db";
import { createPage, saveDoc, updatePage } from "@/lib/pages";
import { readZip } from "@/lib/zip-read";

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
    return NextResponse.json(
      { error: "ZIP 中缺少 metadata.json" },
      { status: 400 },
    );
  }

  let pages: ImportPage[] = [];
  try {
    const metadata = JSON.parse(metadataEntry.toString("utf8")) as {
      pages?: ImportPage[];
    };
    pages = Array.isArray(metadata.pages) ? metadata.pages : [];
  } catch {
    return NextResponse.json(
      { error: "metadata.json 格式不正确" },
      { status: 400 },
    );
  }

  const uploads = getUploadsDir();
  await fs.mkdir(uploads, { recursive: true });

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

      const nextPage = createPage({
        title: page.title || "未命名",
        parentId,
        icon: remap(page.icon),
      });
      const cover = remap(page.cover);
      if (cover) updatePage(nextPage.id, { cover });

      const documentEntry = page.document
        ? archive.get(page.document)
        : undefined;
      if (documentEntry) {
        saveDoc(nextPage.id, remap(documentEntry.toString("utf8")) ?? "[]");
      }

      created.set(page.id, nextPage.id);
      pending.splice(index, 1);
      index -= 1;
      imported += 1;
      progressed = true;
    }

    if (!progressed) {
      for (const page of pending) {
        const nextPage = createPage({ title: page.title || "未命名" });
        created.set(page.id, nextPage.id);
        const documentEntry = page.document
          ? archive.get(page.document)
          : undefined;
        if (documentEntry) {
          saveDoc(nextPage.id, remap(documentEntry.toString("utf8")) ?? "[]");
        }
        imported += 1;
      }
      break;
    }
  }

  return NextResponse.json({ imported, attachments: attachmentCount });
}
