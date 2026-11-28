import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { accountForRequestAsync } from "@/lib/accounts";
import { getDb, getUploadsDir } from "@/lib/db";
import {
  deleteObject,
  listStoredObjects,
  readStorageConfig,
  s3Ready,
} from "@/lib/s3";

export const dynamic = "force-dynamic";

type Orphan = {
  key: string;
  name: string;
  url: string;
  size: number;
  updatedAt: string;
  kind: string;
};

function kind(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

async function listAttachments(accountId?: string): Promise<{
  items: Orphan[];
  source: "local" | "s3";
}> {
  const config = readStorageConfig();
  if (s3Ready(config)) {
    const objects = await listStoredObjects();
    return {
      source: "s3",
      items: objects.map((object) => ({
        key: object.key,
        name: object.key.split("/").pop() ?? object.key,
        url: object.url,
        size: object.size,
        updatedAt: object.updatedAt,
        kind: kind(object.key),
      })),
    };
  }

  const dir = getUploadsDir(accountId);
  const names = await fs.readdir(dir);
  const items = (
    await Promise.all(
      names.map(async (name) => {
        const stat = await fs.stat(path.join(dir, name));
        if (!stat.isFile()) return null;
        return {
          key: name,
          name,
          url: `/api/files/${encodeURIComponent(name)}`,
          size: stat.size,
          updatedAt: stat.mtime.toISOString(),
          kind: kind(name),
        };
      }),
    )
  ).filter((item): item is Orphan => item !== null);
  return { source: "local", items };
}

function referencedText(): string {
  const db = getDb();
  const rows: Array<{ value?: string | null }> = [];
  rows.push(...(db.prepare("SELECT doc AS value FROM page_docs").all() as typeof rows));
  rows.push(
    ...(db.prepare("SELECT doc AS value FROM page_versions").all() as typeof rows),
  );
  rows.push(
    ...(db
      .prepare("SELECT COALESCE(cover, '') || ' ' || COALESCE(icon, '') AS value FROM pages")
      .all() as typeof rows),
  );
  rows.push(
    ...(db.prepare("SELECT icon AS value FROM workspaces").all() as typeof rows),
  );
  rows.push(
    ...(db.prepare("SELECT body AS value FROM comments").all() as typeof rows),
  );
  rows.push(...(db.prepare("SELECT value FROM meta").all() as typeof rows));
  return rows.map((row) => row.value ?? "").join("\n");
}

function findOrphans(items: Orphan[], text: string): Orphan[] {
  return items.filter((item) => {
    if (text.includes(item.url)) return false;
    if (text.includes(item.key)) return false;
    if (text.includes(item.name)) return false;
    return true;
  });
}

export async function GET(request: Request) {
  try {
    const account = await accountForRequestAsync(request);
    const { items, source } = await listAttachments(account?.id);
    const text = referencedText();
    const orphans = findOrphans(items, text);
    return NextResponse.json({ items: orphans, source });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message, items: [] },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as {
    keys?: string[];
  };
  const keys = new Set(body.keys ?? []);
  if (keys.size === 0) {
    return NextResponse.json({ error: "没有要清理的文件" }, { status: 400 });
  }

  try {
    const { items, source } = await listAttachments(account?.id);
    const text = referencedText();
    const targets = findOrphans(items, text).filter((item) =>
      keys.has(item.key),
    );

    for (const item of targets) {
      if (source === "s3") {
        await deleteObject(item.key);
      } else {
        if (item.name.includes("/") || item.name.includes("..")) continue;
        await fs.rm(path.join(getUploadsDir(account?.id), item.name), {
          force: true,
        });
      }
    }

    return NextResponse.json({ deleted: targets.length, source });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 },
    );
  }
}
