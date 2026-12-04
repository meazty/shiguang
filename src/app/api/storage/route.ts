import { NextResponse } from "next/server";
import { invalidateGalleryCache } from "@/lib/gallery-cache";
import {
  galleryReady,
  listBuckets,
  readStorageConfigAsync,
  resolveGallery,
  saveStorageConfigAsync,
  s3Ready,
  type StorageConfig,
} from "@/lib/s3";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  const config = await readStorageConfigAsync(
    account?.role === "owner" ? undefined : account?.id,
  );
  return NextResponse.json({
    mode: config.mode,
    s3: {
      endpoint: config.s3.endpoint,
      region: config.s3.region,
      bucket: config.s3.bucket,
      accessKey: config.s3.accessKey,
      prefix: config.s3.prefix,
      hasSecret: Boolean(config.s3.secretKey),
    },
    gallery: {
      useStorageServer: config.gallery.useStorageServer,
      endpoint: config.gallery.endpoint,
      region: config.gallery.region,
      bucket: config.gallery.bucket,
      accessKey: config.gallery.accessKey,
      prefix: config.gallery.prefix,
      hasSecret: Boolean(config.gallery.secretKey),
    },
    ready: s3Ready(config),
    galleryReady: galleryReady(config),
  });
}

export async function PUT(request: Request) {
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as Partial<StorageConfig>;
  const scope = account?.role === "owner" ? undefined : account?.id;
  const current = await readStorageConfigAsync(scope);
  const next: StorageConfig = {
    mode: body.mode === "s3" ? "s3" : "local",
    s3: {
      ...current.s3,
      ...(body.s3 ?? {}),
      secretKey:
        body.s3?.secretKey && body.s3.secretKey !== "__keep__"
          ? body.s3.secretKey
          : current.s3.secretKey,
    },
    gallery: {
      ...current.gallery,
      ...(body.gallery ?? {}),
      secretKey:
        body.gallery?.secretKey && body.gallery.secretKey !== "__keep__"
          ? body.gallery.secretKey
          : current.gallery.secretKey,
    },
  };
  await saveStorageConfigAsync(next, scope);
  invalidateGalleryCache();
  return NextResponse.json({
    ok: true,
    ready: s3Ready(next),
    galleryReady: galleryReady(next),
  });
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as {
    target?: "files" | "gallery";
  };
  const config = await readStorageConfigAsync(
    account?.role === "owner" ? undefined : account?.id,
  );
  const target = body.target === "gallery" ? "gallery" : "files";
  const s3 = target === "gallery" ? resolveGallery(config) : config.s3;
  if (!s3) {
    return NextResponse.json(
      { ok: false, error: "该存储尚未配置完整" },
      { status: 400 },
    );
  }
  try {
    const buckets = await listBuckets(s3);
    return NextResponse.json({ ok: true, buckets, bucket: s3.bucket });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: (error as Error).message || "连接失败" },
      { status: 502 },
    );
  }
}
