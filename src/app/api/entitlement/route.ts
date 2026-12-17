import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncReadEntitlement } from "@/lib/entitlement";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const status = await asyncReadEntitlement();
  return NextResponse.json(
    { ...status, canManage: account.role === "owner" },
    { headers: { "cache-control": "no-store" } },
  );
}
