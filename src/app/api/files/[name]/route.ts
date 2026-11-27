import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getUploadsDir } from "@/lib/db";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

type Params = { params: Promise<{ name: string }> };

export async function GET(request: Request, { params }: Params) {
  const { name } = await params;
  const url = new URL(request.url);
  const requested = url.searchParams.get("account");
  const account = await accountForRequestAsync(request);

  if (requested && account?.role !== "owner" && requested !== account?.id) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (!/^[a-z0-9-]+\.(png|jpe?g|webp|gif|avif)$/i.test(name)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  const type = MIME[extension];
  if (!type) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const directories = [
    getUploadsDir(requested ?? account?.id),
    getUploadsDir(),
  ];
  for (const directory of directories) {
    try {
      const file = await fs.readFile(
        path.join(/* turbopackIgnore: true */ directory, name),
      );
      return new NextResponse(new Uint8Array(file), {
        headers: {
          "Content-Type": type,
          "Content-Length": String(file.byteLength),
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    } catch {
      /* try next directory */
    }
  }
  return NextResponse.json({ error: "not found" }, { status: 404 });
}
