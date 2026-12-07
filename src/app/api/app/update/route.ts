import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { checkForUpdateAsync } from "@/lib/update-check";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const force = new URL(request.url).searchParams.get("force") === "1";
  return NextResponse.json(await checkForUpdateAsync(force));
}
