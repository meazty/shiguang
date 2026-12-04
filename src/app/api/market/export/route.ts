import { NextResponse } from "next/server";
import { exportMarketPacks } from "@/lib/market";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const packId = new URL(request.url).searchParams.get("packId")?.trim();
  const bundle = await exportMarketPacks(packId || null);
  if (!bundle) {
    return NextResponse.json({ error: "模板包不存在" }, { status: 404 });
  }
  const filename = packId
    ? `${bundle.packs[0].id}-${bundle.packs[0].version}.json`
    : `shiguang-market-${bundle.exportedAt.slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(bundle, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
    },
  });
}
