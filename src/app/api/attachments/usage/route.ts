import { NextResponse } from "next/server";
import {
  galleryReferenceDetails,
  galleryUsageBreakdown,
  galleryUsageDetailRefs,
} from "@/lib/gallery-usage";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const key = params.get("key")?.trim() ?? "";
  const url = params.get("url")?.trim() ?? "";
  if (!key && !url) {
    return NextResponse.json({ error: "缺少文件标识" }, { status: 400 });
  }
  const account = await accountForRequestAsync(request);
  const references = await galleryReferenceDetails(url, key);
  const details = await galleryUsageDetailRefs(url, key);
  if (!account || account.role === "owner") {
    return NextResponse.json({
      references,
      total: references.length,
      breakdown: await galleryUsageBreakdown(url, key),
      details,
    });
  }
  const visible = new Set(
    (await visiblePagesAsync(account)).map((page) => page.id),
  );
  const scopedReferences = references.filter((ref) =>
    visible.has(ref.pageId),
  );
  const scopedDetails = details.filter(
    (ref) => ref.pageId && visible.has(ref.pageId),
  );
  return NextResponse.json({
    references: scopedReferences,
    total: scopedReferences.length,
    breakdown: [],
    details: scopedDetails,
  });
}
