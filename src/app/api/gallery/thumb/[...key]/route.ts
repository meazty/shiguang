import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getDataDir } from "@/lib/db";
import { getGalleryObject, readStorageConfig } from "@/lib/s3";
import { accountForRequest } from "@/lib/accounts";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

function thumbnailPath(key: string): string {
  const config = readStorageConfig();
  const signature = [
    config.gallery.endpoint,
    config.gallery.bucket,
    config.gallery.prefix,
    key,
  ].join("|");
  const hash = crypto.createHash("sha1").update(signature).digest("hex");
  return path.join(getDataDir(), "thumbnails", `${hash}.webp`);
}

export async function GET(_request: Request, { params }: Params) {
  const { key } = await params;
  const objectKey = key.map((segment) => decodeURIComponent(segment)).join("/");
  if (objectKey.includes("..")) {
    return new NextResponse("bad key", { status: 400 });
  }

  const file = thumbnailPath(objectKey);
  try {
    const cached = await fs.readFile(file);
    return new NextResponse(new Uint8Array(cached), {
      headers: {
        "content-type": "image/webp",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    /* generate below */
  }

  const object = await getGalleryObject(objectKey);
  if (!object) return new NextResponse("not found", { status: 404 });

  try {
    const thumb = await sharp(object.body)
      .rotate()
      .resize({ width: 320, height: 220, fit: "cover", withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, thumb);
    return new NextResponse(new Uint8Array(thumb), {
      headers: {
        "content-type": "image/webp",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("thumbnail failed", { status: 500 });
  }
}
