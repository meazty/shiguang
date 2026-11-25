import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  galleryReady,
  listGallery,
  readStorageConfig,
} from "@/lib/s3";
import {
  galleryConfigKey,
  readGalleryCache,
  writeGalleryCache,
} from "@/lib/gallery-cache";

export const dynamic = "force-dynamic";

function etagOf(items: unknown): string {
  return `"${crypto
    .createHash("sha1")
    .update(JSON.stringify(items))
    .digest("hex")}"`;
}

export async function GET(request: Request) {
  const config = readStorageConfig();
  if (!galleryReady(config)) {
    return NextResponse.json({ items: [], ready: false });
  }

  const key = galleryConfigKey(config);
  let items = readGalleryCache(key);
  let cacheState = "hit";

  if (!items) {
    try {
      items = await listGallery();
      writeGalleryCache(key, items);
      cacheState = "miss";
    } catch (error) {
      return NextResponse.json(
        { items: [], ready: true, error: (error as Error).message },
        { status: 500 },
      );
    }
  }

  const etag = etagOf(items);
  const headers = {
    "cache-control": "private, max-age=30, stale-while-revalidate=300",
    etag,
    "x-gallery-cache": cacheState,
  };

  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers });
  }

  return NextResponse.json({ items, ready: true }, { headers });
}
