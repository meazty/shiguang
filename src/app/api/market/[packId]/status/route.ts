import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  MarketError,
  setMarketPackEnabled,
} from "@/lib/market";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ packId: string }> };

export async function POST(request: Request, { params }: Params) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const { packId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    enabled?: unknown;
  };
  if (typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "缺少启用状态" }, { status: 400 });
  }
  const account = await accountForRequestAsync(request);
  try {
    const install = await setMarketPackEnabled(
      packId,
      body.enabled,
      account?.id ?? null,
    );
    return NextResponse.json({ install });
  } catch (error) {
    const status = error instanceof MarketError ? error.status : 500;
    return NextResponse.json(
      { error: (error as Error).message || "操作失败" },
      { status },
    );
  }
}
