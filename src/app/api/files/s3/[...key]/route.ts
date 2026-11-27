import { NextResponse } from "next/server";
import { getObject } from "@/lib/s3";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string[] }> };

export async function GET(request: Request, { params }: Params) {
  const { key } = await params;
  const account = await accountForRequestAsync(request);
  const objectKey = key.map((segment) => decodeURIComponent(segment)).join("/");
  if (objectKey.includes("..")) {
    return new NextResponse("bad key", { status: 400 });
  }
  const owner = objectKey.match(/^accounts\/([^/]+)\//)?.[1] ?? null;
  if (
    account &&
    account.role !== "owner" &&
    (!owner || owner !== account.id)
  ) {
    return new NextResponse("not found", { status: 404 });
  }
  const object = await getObject(objectKey);
  if (!object) return new NextResponse("not found", { status: 404 });
  return new NextResponse(new Uint8Array(object.body), {
    headers: {
      "content-type": object.contentType,
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
