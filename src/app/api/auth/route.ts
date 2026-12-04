import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  clearAccountFailuresAsync,
  clearAuthFailuresAsync,
  disableAuthAsync,
  issueSessionAsync,
  rateLimitStatusAsync,
  rateLimitUsernameAsync,
  readAuthAsync,
  recordAccountFailureAsync,
  recordAuthFailureAsync,
  revokeAllSessionsAsync,
  revokeSessionAsync,
  sessionIdFromToken,
  setAccessKeyAsync,
  verifyKeyAsync,
  verifySessionAsync,
} from "@/lib/auth";
import { denyAdminAsync } from "@/lib/permissions";
import { purgeDueAccountsAsync } from "@/lib/account-deletion";
import { accountForKeyAsync } from "@/lib/account-keys";
import { recordAuthEventAsync } from "@/lib/auth-events";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { verifyTotpStep } from "@/lib/totp";
import { consumeRecoveryCodeAsync } from "@/lib/recovery-codes";
import {
  accountForRequestAsync,
  ensureOwnerAccountAsync,
  getAccountAsync,
  verifyAccountAsync,
} from "@/lib/accounts";
import {
  clientIp,
  isSecureRequest,
  proxyTrusted,
} from "@/lib/request-security";

export const dynamic = "force-dynamic";

function cookieToken(request: Request): string | undefined {
  return request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1];
}

export async function GET(request: Request) {
  const config = await readAuthAsync();
  const account = await accountForRequestAsync(request);
  return NextResponse.json({
    enabled: config.enabled,
    authenticated: !config.enabled || await verifySessionAsync(cookieToken(request)),
    role: account?.role ?? null,
    username: account?.username ?? null,
  });
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  // Without a trusted proxy every client shares one bucket, so an IP limit
  // would only let anyone lock out login; per-username limits still apply.
  const limit = proxyTrusted()
    ? await rateLimitStatusAsync(ip)
    : { limited: false, retryAfter: 0 };
  if (limit.limited) {
    return NextResponse.json(
      {
        error: `尝试次数过多，请在 ${limit.retryAfter} 秒后再试`,
      },
      {
        status: 429,
        headers: { "retry-after": String(limit.retryAfter) },
      },
    );
  }
  const body = (await request.json().catch(() => ({}))) as {
    key?: string;
    username?: string;
    password?: string;
    code?: string;
  };
  let accountId: string | null = null;
  if (body.username) {
    const accountLimit = await rateLimitUsernameAsync(body.username);
    if (accountLimit.limited) {
      return NextResponse.json(
        {
          error: `该账号尝试次数过多，请在 ${accountLimit.retryAfter} 秒后再试`,
        },
        {
          status: 429,
          headers: { "retry-after": String(accountLimit.retryAfter) },
        },
      );
    }
    const account = await verifyAccountAsync(body.username, body.password ?? "");
    if (!account) {
      await recordAuthFailureAsync(ip);
      await recordAccountFailureAsync(body.username);
      await recordAuthEventAsync({
        username: body.username,
        method: "password",
        success: false,
        ip,
        userAgent: request.headers.get("user-agent") ?? "",
      });
      return NextResponse.json(
        { error: "用户名或密码不正确" },
        { status: 401 },
      );
    }
    const totp = await getAsyncDbAdapter().get<{
      totp_secret?: string | null;
      totp_enabled_at?: string | null;
      totp_last_step?: number | null;
    }>(
      "SELECT totp_secret, totp_enabled_at, totp_last_step FROM accounts WHERE id = ?",
      [account.id],
    );
    if (totp?.totp_secret && totp?.totp_enabled_at) {
      if (!body.code) {
        return NextResponse.json({ totpRequired: true }, { status: 401 });
      }
      const step = verifyTotpStep(totp.totp_secret, body.code);
      let accepted = false;
      if (step !== null) {
        // Strictly increasing steps stop a captured code from being replayed.
        const result = await getAsyncDbAdapter().run(
          "UPDATE accounts SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)",
          [step, account.id, step],
        );
        accepted = result.changes > 0;
      } else {
        accepted = await consumeRecoveryCodeAsync(account.id, body.code);
      }
      if (!accepted) {
        await recordAuthFailureAsync(ip);
        await recordAccountFailureAsync(body.username);
        return NextResponse.json(
          { error: "两步验证码或恢复码不正确或已使用" },
          { status: 401 },
        );
      }
    }
    accountId = account.id;
  } else {
    if (!body.key) {
      await recordAuthFailureAsync(ip);
      await recordAuthEventAsync({
        method: "key",
        success: false,
        ip,
        userAgent: request.headers.get("user-agent") ?? "",
      });
      return NextResponse.json({ error: "访问密钥不正确" }, { status: 401 });
    }
    const personal = await accountForKeyAsync(body.key);
    if (personal) {
      accountId = personal.id;
    } else {
      await recordAuthFailureAsync(ip);
      await recordAuthEventAsync({
        method: "key",
        success: false,
        ip,
        userAgent: request.headers.get("user-agent") ?? "",
      });
      return NextResponse.json(
        { error: "访问密钥不正确，或该账号未生成个人密钥" },
        { status: 401 },
      );
    }
  }
  const signedIn = accountId ? await getAccountAsync(accountId) : null;
  await recordAuthEventAsync({
    accountId,
    username: signedIn?.username ?? body.username ?? "",
    method: body.username ? "password" : "key",
    success: true,
    ip,
    userAgent: request.headers.get("user-agent") ?? "",
  });
  if (body.username) await clearAccountFailuresAsync(body.username);
  await clearAuthFailuresAsync(ip);
  const response = NextResponse.json({ ok: true, account: signedIn });
  response.cookies.set(
    AUTH_COOKIE,
    await issueSessionAsync({
      userAgent: request.headers.get("user-agent") ?? "",
      ip,
      accountId: accountId ?? undefined,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    },
  );
  return response;
}

export async function PUT() {
  return NextResponse.json(
    { error: "实例访问密钥已移除，请使用账号密码或个人访问密钥" },
    { status: 410 },
  );
}

export async function DELETE(request: Request) {
  const sid = sessionIdFromToken(cookieToken(request));
  if (sid) await revokeSessionAsync(sid);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
