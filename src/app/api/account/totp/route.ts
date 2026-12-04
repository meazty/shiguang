import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { accountForRequestAsync, verifyAccountAsync } from "@/lib/accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { generateTotpSecret, totpUri, verifyTotpStep } from "@/lib/totp";
import { countRecoveryCodesAsync, createRecoveryCodesAsync } from "@/lib/recovery-codes";

export const dynamic = "force-dynamic";

function hash(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  const row = await getAsyncDbAdapter().get<{
    totp_secret?: string | null;
    totp_enabled_at?: string | null;
  }>("SELECT totp_secret, totp_enabled_at FROM accounts WHERE id = ?", [
    account.id,
  ]);
  return NextResponse.json({
    enabled: Boolean(row?.totp_secret && row?.totp_enabled_at),
    pending: Boolean(row?.totp_secret && !row?.totp_enabled_at),
    recoveryCodes: await countRecoveryCodesAsync(account.id),
  });
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  const db = getAsyncDbAdapter();
  const row = await db.get<{ totp_enabled_at?: string | null }>(
    "SELECT totp_enabled_at FROM accounts WHERE id = ?",
    [account.id],
  );
  if (row?.totp_enabled_at) {
    return NextResponse.json(
      { error: "两步验证已开启，请先关闭" },
      { status: 409 },
    );
  }
  const secret = generateTotpSecret();
  await db.run(
    "UPDATE accounts SET totp_secret = ?, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?",
    [secret, account.id],
  );
  return NextResponse.json({
    secret,
    uri: totpUri("拾光", account.username, secret),
  });
}

export async function PUT(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { code?: string };
  const db = getAsyncDbAdapter();
  const row = await db.get<{ totp_secret?: string | null }>(
    "SELECT totp_secret FROM accounts WHERE id = ?",
    [account.id],
  );
  if (!row?.totp_secret) {
    return NextResponse.json({ error: "请先生成密钥" }, { status: 400 });
  }
  const step = body.code ? verifyTotpStep(row.totp_secret, body.code) : null;
  if (step === null) {
    return NextResponse.json({ error: "验证码不正确" }, { status: 400 });
  }
  await db.run(
    "UPDATE accounts SET totp_enabled_at = ?, totp_last_step = ? WHERE id = ?",
    [new Date().toISOString(), step, account.id],
  );
  const recoveryCodes = await createRecoveryCodesAsync(account.id);
  return NextResponse.json({ ok: true, recoveryCodes });
}

export async function DELETE(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    password?: string;
  };
  if (
    !body.password ||
    !(await verifyAccountAsync(account.username, body.password))
  ) {
    return NextResponse.json({ error: "密码不正确" }, { status: 400 });
  }
  const db = getAsyncDbAdapter();
  await db.run(
    "UPDATE accounts SET totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?",
    [account.id],
  );
  await db.run("DELETE FROM account_recovery_codes WHERE account_id = ?", [
    account.id,
  ]);
  return NextResponse.json({ ok: true });
}
