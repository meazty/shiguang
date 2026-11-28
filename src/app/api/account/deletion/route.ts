import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  cancelAccountDeletionAsync,
  deletionStatusAsync,
  requestAccountDeletionAsync,
} from "@/lib/account-deletion";

export const dynamic = "force-dynamic";

async function current(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return null;
  return account;
}

export async function GET(request: Request) {
  const account = await current(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  return NextResponse.json({
    deletion: await deletionStatusAsync(account.id),
    role: account.role,
  });
}

export async function POST(request: Request) {
  const account = await current(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  try {
    return NextResponse.json({
      deletion: await requestAccountDeletionAsync(account.id),
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "申请失败" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const account = await current(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  await cancelAccountDeletionAsync(account.id);
  return NextResponse.json({ ok: true });
}
