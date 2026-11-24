import { NextResponse } from "next/server";
import { listGallery, readStorageConfig, s3Ready } from "@/lib/s3";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = readStorageConfig();
  if (!s3Ready(config)) {
    return NextResponse.json({ items: [], ready: false });
  }
  try {
    const items = await listGallery();
    return NextResponse.json({ items, ready: true });
  } catch (error) {
    return NextResponse.json(
      { items: [], ready: true, error: (error as Error).message },
      { status: 500 },
    );
  }
}
