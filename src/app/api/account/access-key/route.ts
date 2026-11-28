import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  accountKeyStatusAsync,
  createAccountKeyAsync,
  revokeAccountKeyAsync,
} from "@/lib/account-keys";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  return NextResponse.json({ key: await accountKeyStatusAsync(account.id) });
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  return NextResponse.json({ accessKey: await createAccountKeyAsync(account.id) });
}

export async function DELETE(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  await revokeAccountKeyAsync(account.id);
  return NextResponse.json({ ok: true });
}
