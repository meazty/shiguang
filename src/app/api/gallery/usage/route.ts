import { NextResponse } from "next/server";
import { listGallery } from "@/lib/s3";
import {
  galleryReferenceDetails,
  galleryUsage,
  galleryUsageBreakdown,
  galleryUsageDetailRefs,
} from "@/lib/gallery-usage";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const key = (new URL(request.url).searchParams.get("key") ?? "").trim();
  if (!key) {
    return NextResponse.json({ error: "缺少文件 key" }, { status: 400 });
  }
  const items = await listGallery();
  const item = items.find((entry) => entry.key === key);
  if (!item) {
    return NextResponse.json({ error: "图库中找不到这张图片" }, { status: 404 });
  }
  const references = galleryReferenceDetails(item.url, item.key);
  const usage = galleryUsage(items)[item.key] ?? references.length;
  return NextResponse.json({
    references,
    total: usage,
    breakdown: galleryUsageBreakdown(item.url, item.key),
    details: galleryUsageDetailRefs(item.url, item.key),
  });
}
