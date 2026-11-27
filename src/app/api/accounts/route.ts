import { NextResponse } from "next/server";
import { createAccount, listAccounts } from "@/lib/accounts";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json({ accounts: listAccounts() }); }
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { username?: string; password?: string; displayName?: string };
  if (!body.username?.trim() || !body.password || body.password.length < 6) {
    return NextResponse.json({ error: "用户名和至少 6 位密码必填" }, { status: 400 });
  }
  try { return NextResponse.json({ account: createAccount({ username: body.username, password: body.password, displayName: body.displayName }) }, { status: 201 }); }
  catch { return NextResponse.json({ error: "用户名已存在" }, { status: 409 }); }
}
