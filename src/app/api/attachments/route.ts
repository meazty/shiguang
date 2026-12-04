import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getUploadsDir } from "@/lib/db";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  deleteObject,
  listObjects,
  readStorageConfigAsync,
  s3Ready,
  storageConfigForKeyAsync,
} from "@/lib/s3";

export const dynamic = "force-dynamic";

type Attachment = {
  name: string;
  url: string;
  size: number;
  updatedAt: string;
};

function kind(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  const scope = account && account.role !== "owner" ? account.id : undefined;
  const config = await readStorageConfigAsync(scope);
  if (s3Ready(config)) {
    try {
      const objects = await listObjects(
        scope ? `accounts/${scope}/` : "accounts/",
        500,
        config,
      );
      return NextResponse.json({
        items: objects
          .map((object) => ({
            key: object.key,
            name: object.key.split("/").pop() ?? object.key,
            url: object.url,
            size: object.size,
            updatedAt: object.updatedAt,
            kind: kind(object.key),
          }))
          .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
        source: "s3",
      });
    } catch (error) {
      return NextResponse.json(
        { items: [], source: "s3", error: (error as Error).message },
        { status: 500 },
      );
    }
  }

  const dir = getUploadsDir(account?.id);
  try {
    const names = await fs.readdir(dir);
    const items = await Promise.all(
      names.map(async (name) => {
        const stat = await fs.stat(path.join(dir, name));
        return {
          key: name,
          name,
          url: `/api/files/${encodeURIComponent(name)}`,
          size: stat.size,
          updatedAt: stat.mtime.toISOString(),
          kind: kind(name),
        };
      }),
    );
    return NextResponse.json({
      items: items
        .filter((item) => item.size > 0)
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
      source: "local",
    });
  } catch {
    return NextResponse.json({ items: [], source: "local" });
  }
}
export async function DELETE(request: Request) {
  const account = await accountForRequestAsync(request);
  const scope = account && account.role !== "owner" ? account.id : undefined;
  const url = new URL(request.url);
  const key = url.searchParams.get("key");
  const name = url.searchParams.get("name");
  if (!key && !name) {
    return NextResponse.json({ error: "缺少文件标识" }, { status: 400 });
  }
  const config = await readStorageConfigAsync(scope);
  try {
    if (s3Ready(config)) {
      if (!key) {
        return NextResponse.json({ error: "缺少对象 key" }, { status: 400 });
      }
      if (scope && !key.startsWith(`accounts/${scope}/`)) {
        return NextResponse.json({ error: "文件不存在" }, { status: 404 });
      }
      const target = await storageConfigForKeyAsync(key);
      if (!s3Ready(target)) {
        return NextResponse.json({ error: "文件不存在" }, { status: 404 });
      }
      await deleteObject(key, target);
    } else {
      if (!name || name.includes("/") || name.includes("..")) {
        return NextResponse.json({ error: "非法文件名" }, { status: 400 });
      }
      await fs.rm(path.join(getUploadsDir(account?.id), name), { force: true });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "删除失败" },
      { status: 500 },
    );
  }
}