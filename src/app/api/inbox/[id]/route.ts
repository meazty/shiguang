import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { removeInboxItemAsync } from "@/lib/inbox";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: Params) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const { id } = await params;
  await removeInboxItemAsync(id, account.id);
  return NextResponse.json({ ok: true });
}
