import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const dynamic = "force-dynamic";

const USERNAME = /^[a-zA-Z0-9_-]{3,32}$/;
const COOLDOWN = 30 * 24 * 60 * 60 * 1000;

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  const row = await getAsyncDbAdapter().get<{ username_changed_at?: string | null }>(
    "SELECT username_changed_at FROM accounts WHERE id = ?",
    [account.id],
  );
  const changedAt = row?.username_changed_at ?? null;
  return NextResponse.json({
    username: account.username,
    changedAt,
    nextChangeAt: changedAt
      ? new Date(new Date(changedAt).getTime() + COOLDOWN).toISOString()
      : null,
  });
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    username?: string;
  };
  const username = body.username?.trim() ?? "";
  if (!USERNAME.test(username)) {
    return NextResponse.json(
      { error: "用户名需为 3–32 位字母、数字、下划线或短横线" },
      { status: 400 },
    );
  }
  const db = getAsyncDbAdapter();
  const current = await db.get<{ username_changed_at?: string | null }>(
    "SELECT username_changed_at FROM accounts WHERE id = ?",
    [account.id],
  );
  if (current?.username_changed_at) {
    const next =
      new Date(current.username_changed_at).getTime() + COOLDOWN;
    if (Date.now() < next) {
      return NextResponse.json(
        {
          error: `登录账号每月只能修改一次，下次可修改时间：${new Date(next).toLocaleString("zh-CN")}`,
        },
        { status: 429 },
      );
    }
  }
  const exists = await db.get<{ id: string }>(
    "SELECT id FROM accounts WHERE lower(username) = lower(?) AND id != ?",
    [username, account.id],
  );
  if (exists) {
    return NextResponse.json({ error: "该登录账号已被使用" }, { status: 409 });
  }
  const changedAt = new Date().toISOString();
  await db.run(
    "UPDATE accounts SET username = ?, username_changed_at = ? WHERE id = ?",
    [username, changedAt, account.id],
  );
  return NextResponse.json({
    ok: true,
    username,
    changedAt,
    nextChangeAt: new Date(Date.now() + COOLDOWN).toISOString(),
  });
}
