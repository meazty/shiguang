import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { importMarketPacks, MarketError } from "@/lib/market";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "无法解析模板包 JSON" }, { status: 400 });
  }
  const account = await accountForRequestAsync(request);
  try {
    const { packs, overwritten } = await importMarketPacks(
      (body as { pack?: unknown }).pack ?? body,
      account?.id ?? null,
    );
    return NextResponse.json(
      { pack: packs[0], packs, overwritten },
      { status: 201 },
    );
  } catch (error) {
    const status = error instanceof MarketError ? error.status : 500;
    return NextResponse.json(
      { error: (error as Error).message || "导入失败" },
      { status },
    );
  }
}
