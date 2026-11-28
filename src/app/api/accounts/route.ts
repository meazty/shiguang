import { NextResponse } from "next/server";
import { createAccountAsync, listAccountsAsync } from "@/lib/accounts";
import { denyAdminAsync } from "@/lib/permissions";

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
  if (!body.username?.trim() || !body.password || body.password.length < 6) {
    return NextResponse.json(
      { error: "用户名和至少 6 位密码必填" },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json(
      {
        account: await createAccountAsync({
          username: body.username,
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
