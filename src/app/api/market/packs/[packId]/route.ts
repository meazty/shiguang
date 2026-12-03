import { NextResponse } from "next/server";
import { MarketError, removeCustomMarketPack } from "@/lib/market";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ packId: string }> };

export async function DELETE(request: Request, { params }: Params) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const { packId } = await params;
  try {
    await removeCustomMarketPack(packId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof MarketError ? error.status : 500;
    return NextResponse.json(
      { error: (error as Error).message || "删除失败" },
      { status },
    );
  }
}
