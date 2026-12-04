import { NextResponse } from "next/server";
import { accountForRequestAsync, searchAccountsAsync } from "@/lib/accounts";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const account = await accountForRequestAsync(request);
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!query) return NextResponse.json({ users: [] });
  const users = await searchAccountsAsync(
    query.slice(0, 40),
    account?.id ?? null,
    8,
  );
  return NextResponse.json({ users });
}
