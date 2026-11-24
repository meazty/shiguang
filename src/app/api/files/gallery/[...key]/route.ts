import { NextResponse } from "next/server";
import { getGalleryObject } from "@/lib/s3";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

export async function GET(_request: Request, { params }: Params) {
  const { key } = await params;
  const objectKey = key.map((segment) => decodeURIComponent(segment)).join("/");
  if (objectKey.includes("..")) {
    return new NextResponse("bad key", { status: 400 });
  }
  const object = await getGalleryObject(objectKey);
  if (!object) return new NextResponse("not found", { status: 404 });
  return new NextResponse(new Uint8Array(object.body), {
    headers: {
      "content-type": object.contentType,
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
