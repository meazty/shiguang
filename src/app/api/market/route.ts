import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { marketCatalog } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return NextResponse.json({
    packs: await marketCatalog(),
    canManage: account.role === "owner",
  });
}
