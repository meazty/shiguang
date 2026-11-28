import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  disableAuth,
  disableAuthAsync,
  clearAuthFailures,
  clearAuthFailuresAsync,
  clearAccountFailuresAsync,
  issueSession,
  issueSessionAsync,
  rateLimitStatus,
  rateLimitStatusAsync,
  rateLimitUsernameAsync,
  readAuth,
  readAuthAsync,
  recordAuthFailure,
  recordAuthFailureAsync,
  recordAccountFailureAsync,
  revokeAllSessions,
  revokeAllSessionsAsync,
  revokeSession,
  revokeSessionAsync,
  sessionIdFromToken,
  setAccessKey,
  setAccessKeyAsync,
  verifyKey,
  verifyKeyAsync,
  verifySession,
  verifySessionAsync,
} from "@/lib/auth";
import { denyAdminAsync } from "@/lib/permissions";
import { purgeDueAccountsAsync } from "@/lib/account-deletion";
import { accountForKeyAsync } from "@/lib/account-keys";
import { recordAuthEventAsync } from "@/lib/auth-events";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { verifyTotp } from "@/lib/totp";
import { consumeRecoveryCodeAsync } from "@/lib/recovery-codes";
import { accountForRequestAsync, ensureOwnerAccount, ensureOwnerAccountAsync, getAccount, getAccountAsync, verifyAccount, verifyAccountAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

function secure(request: Request) {
  return new URL(request.url).protocol === "https:";
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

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
  const limit = await rateLimitStatusAsync(ip);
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
    }>(
      "SELECT totp_secret, totp_enabled_at FROM accounts WHERE id = ?",
      [account.id],
    );
    if (totp?.totp_secret && totp?.totp_enabled_at) {
      if (!body.code) {
        return NextResponse.json({ totpRequired: true }, { status: 401 });
      }
      if (
        !verifyTotp(totp.totp_secret, body.code) &&
        !(await consumeRecoveryCodeAsync(account.id, body.code))
      ) {
        await recordAuthFailureAsync(ip);
        await recordAccountFailureAsync(body.username);
        return NextResponse.json(
          { error: "两步验证码或恢复码不正确" },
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
      secure: secure(request),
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
