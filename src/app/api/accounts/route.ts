import { NextResponse } from "next/server";
import { createAccountAsync, listAccountsAsync } from "@/lib/accounts";
import { denyAdminAsync } from "@/lib/permissions";
import { denyNewSeatAsync } from "@/lib/entitlement";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({ accounts: await listAccountsAsync() });
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    username?: string;
    password?: string;
    displayName?: string;
  };
  const username = body.username?.trim() ?? "";
  if (!username || !body.password || body.password.length < 6) {
    return NextResponse.json(
      { error: "用户名和至少 6 位密码必填" },
      { status: 400 },
    );
  }
  const existing = await getAsyncDbAdapter().get<{ ok?: unknown }>(
    "SELECT 1 AS ok FROM accounts WHERE lower(username) = lower(?)",
    [username],
  );
  if (existing?.ok) {
    return NextResponse.json({ error: "用户名已存在" }, { status: 409 });
  }
  const seatDenied = await denyNewSeatAsync();
  if (seatDenied) return seatDenied;
  try {
    return NextResponse.json(
      {
        account: await createAccountAsync({
          username,
          password: body.password,
          displayName: body.displayName,
        }),
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ error: "用户名已存在" }, { status: 409 });
  }
}
