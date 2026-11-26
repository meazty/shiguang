import { NextResponse } from "next/server";
import {
  galleryReferenceDetails,
  galleryUsageBreakdown,
  galleryUsageDetailRefs,
} from "@/lib/gallery-usage";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const key = params.get("key")?.trim() ?? "";
  const url = params.get("url")?.trim() ?? "";
  if (!key && !url) {
    return NextResponse.json({ error: "缺少文件标识" }, { status: 400 });
  }
  const references = galleryReferenceDetails(url, key);
  return NextResponse.json({
    references,
    total: references.length,
    breakdown: galleryUsageBreakdown(url, key),
    details: galleryUsageDetailRefs(url, key),
  });
}
