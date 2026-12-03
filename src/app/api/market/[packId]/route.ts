import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  MarketError,
  marketPackView,
  uninstallMarketPack,
} from "@/lib/market";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ packId: string }> };

export async function GET(request: Request, { params }: Params) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const { packId } = await params;
  const pack = await marketPackView(packId);
  if (!pack) {
    return NextResponse.json({ error: "模板包不存在" }, { status: 404 });
  }
  return NextResponse.json({
    pack,
    canManage: account.role === "owner",
  });
}

export async function DELETE(request: Request, { params }: Params) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const { packId } = await params;
  try {
    await uninstallMarketPack(packId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof MarketError ? error.status : 500;
    return NextResponse.json(
      { error: (error as Error).message || "卸载失败" },
      { status },
    );
  }
}
