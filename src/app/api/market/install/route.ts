import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  installMarketPack,
  MarketError,
} from "@/lib/market";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    packId?: string;
    action?: string;
  };
  if (!body.packId?.trim()) {
    return NextResponse.json({ error: "缺少模板包" }, { status: 400 });
  }
  if (
    body.action !== undefined &&
    body.action !== "install" &&
    body.action !== "upgrade" &&
    body.action !== "repair"
  ) {
    return NextResponse.json({ error: "不支持的操作" }, { status: 400 });
  }
  const account = await accountForRequestAsync(request);
  try {
    const install = await installMarketPack(
      body.packId.trim(),
      account?.id ?? null,
      body.action ?? "install",
    );
    return NextResponse.json({ install }, { status: 201 });
  } catch (error) {
    const status = error instanceof MarketError ? error.status : 500;
    return NextResponse.json(
      { error: (error as Error).message || "安装失败" },
      { status },
    );
  }
}
