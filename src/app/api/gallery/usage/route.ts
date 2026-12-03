import { NextResponse } from "next/server";
import { listGallery, readStorageConfigAsync } from "@/lib/s3";
import {
  galleryReferenceDetails,
  galleryReferenceText,
  galleryUsage,
  galleryUsageBreakdown,
  galleryUsageDetailRefs,
} from "@/lib/gallery-usage";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const key = (new URL(request.url).searchParams.get("key") ?? "").trim();
  if (!key) {
    return NextResponse.json({ error: "缺少文件 key" }, { status: 400 });
  }
  const account = await accountForRequestAsync(request);
  const config = await readStorageConfigAsync(
    account && account.role !== "owner" ? account.id : undefined,
  );
  const items = await listGallery(200, config);
  const item = items.find((entry) => entry.key === key);
  if (!item) {
    return NextResponse.json({ error: "图库中找不到这张图片" }, { status: 404 });
  }
  const references = await galleryReferenceDetails(item.url, item.key);
  const usage =
    galleryUsage(items, await galleryReferenceText())[item.key] ??
    references.length;
  return NextResponse.json({
    references,
    total: usage,
    breakdown: await galleryUsageBreakdown(item.url, item.key),
    details: await galleryUsageDetailRefs(item.url, item.key),
  });
}
