import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { syncStatus } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  // Sync is device-level infrastructure owned by the owner account. Members
  // still poll this endpoint from AutoSync, so answer with a quiet "off".
  if (account.role !== "owner") {
    return NextResponse.json({ configured: false });
  }
  return NextResponse.json(await syncStatus());
}
