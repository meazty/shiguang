import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncBuildPageGraph } from "@/lib/graph";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  return NextResponse.json(await asyncBuildPageGraph(account));
}
