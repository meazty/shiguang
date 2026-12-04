import { NextResponse } from "next/server";
import { getGalleryObject } from "@/lib/s3";
import { accountForRequestAsync } from "@/lib/accounts";
import { fileDownloadDeniedAsync } from "@/lib/file-permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

export async function GET(request: Request, { params }: Params) {
  const { key } = await params;
  const account = await accountForRequestAsync(request);
  let objectKey: string;
  try {
    objectKey = key.map((segment) => decodeURIComponent(segment)).join("/");
  } catch {
    return new NextResponse("bad key", { status: 400 });
  }
  if (objectKey.includes("..")) {
    return new NextResponse("bad key", { status: 400 });
  }
  if (await fileDownloadDeniedAsync(request, objectKey)) {
    return new NextResponse("forbidden", { status: 403 });
  }
  if (
    account &&
    account.role !== "owner" &&
    !objectKey.startsWith(`accounts/${account.id}/`)
  ) {
    return new NextResponse("not found", { status: 404 });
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
