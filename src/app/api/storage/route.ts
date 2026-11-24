import { NextResponse } from "next/server";
import {
  listBuckets,
  readStorageConfig,
  saveStorageConfig,
  s3Ready,
  type StorageConfig,
} from "@/lib/s3";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = readStorageConfig();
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
    ready: s3Ready(config),
  });
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Partial<StorageConfig>;
  const current = readStorageConfig();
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
  };
  saveStorageConfig(next);
  return NextResponse.json({ ok: true, ready: s3Ready(next) });
}

export async function POST() {
  try {
    const buckets = await listBuckets();
    return NextResponse.json({ ok: true, buckets });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: (error as Error).message || "连接失败" },
      { status: 502 },
    );
  }
}
