import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  deleteGalleryObject,
  galleryReady,
  listGallery,
  readStorageConfigAsync,
} from "@/lib/s3";
import {
  galleryReferenceText,
  galleryUsage,
} from "@/lib/gallery-usage";
import {
  galleryConfigKey,
  invalidateGalleryCache,
  readGalleryCache,
  writeGalleryCache,
} from "@/lib/gallery-cache";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

function etagOf(items: unknown): string {
  return `"${crypto
    .createHash("sha1")
    .update(JSON.stringify(items))
    .digest("hex")}"`;
}

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  const config = await readStorageConfigAsync(account?.id);
  if (!galleryReady(config)) {
    return NextResponse.json({ items: [], ready: false });
  }

  const key = `${galleryConfigKey(config)}|${account?.id ?? "all"}`;
  let items = readGalleryCache(key);
  let cacheState = "hit";

  if (!items) {
    try {
      items = await listGallery(200, config);
      if (account && account.role !== "owner") {
        items = items.filter((item) =>
          item.key.startsWith(`accounts/${account.id}/`),
        );
      }
      writeGalleryCache(key, items);
      cacheState = "miss";
    } catch (error) {
      return NextResponse.json(
        { items: [], ready: true, error: (error as Error).message },
        { status: 500 },
      );
    }
  }

  const usage =
    account && account.role !== "owner"
      ? {}
      : galleryUsage(items, await galleryReferenceText());
  const etag = etagOf({ items, usage });
  const headers = {
    "cache-control": "private, max-age=30, stale-while-revalidate=300",
    etag,
    "x-gallery-cache": cacheState,
  };

  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers });
  }

  return NextResponse.json({ items, usage, ready: true }, { headers });
}
export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { key?: string };
  const key = body.key?.trim();
  if (!key || key.includes("..")) {
    return NextResponse.json({ error: "缺少文件 key" }, { status: 400 });
  }

  const account = await accountForRequestAsync(request);
  const config = await readStorageConfigAsync(account?.id);
  if (!galleryReady(config)) {
    return NextResponse.json({ error: "图库尚未配置" }, { status: 400 });
  }
  if (
    account &&
    account.role !== "owner" &&
    !key.startsWith(`accounts/${account.id}/`)
  ) {
    return NextResponse.json({ error: "文件不存在" }, { status: 404 });
  }

  const items =
    readGalleryCache(`${galleryConfigKey(config)}|${account?.id ?? "all"}`) ??
    (await listGallery(200, config));
  const usage = galleryUsage(items, await galleryReferenceText());
  const referenced = usage[key] ?? 0;
  if (referenced > 0) {
    return NextResponse.json(
      { error: `这张图片仍被 ${referenced} 处引用，不能删除` },
      { status: 409 },
    );
  }

  try {
    await deleteGalleryObject(key, config);
    invalidateGalleryCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 },
    );
  }
}