import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  disableAuth,
  disableAuthAsync,
  clearAuthFailures,
  clearAuthFailuresAsync,
  issueSession,
  issueSessionAsync,
  rateLimitStatus,
  rateLimitStatusAsync,
  readAuth,
  readAuthAsync,
  recordAuthFailure,
  recordAuthFailureAsync,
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
  };
  let accountId: string | null = null;
  if (body.username) {
    const account = await verifyAccountAsync(body.username, body.password ?? "");
    if (!account) {
      await recordAuthFailureAsync(ip);
      return NextResponse.json(
        { error: "用户名或密码不正确" },
        { status: 401 },
      );
    }
    accountId = account.id;
  } else {
    if (!body.key) {
      await recordAuthFailureAsync(ip);
      return NextResponse.json({ error: "访问密钥不正确" }, { status: 401 });
    }
    const personal = await accountForKeyAsync(body.key);
    if (personal) {
      accountId = personal.id;
    } else if (await verifyKeyAsync(body.key)) {
      accountId = (await ensureOwnerAccountAsync()).id;
    } else {
      await recordAuthFailureAsync(ip);
      return NextResponse.json({ error: "访问密钥不正确" }, { status: 401 });
    }
  }
  await clearAuthFailuresAsync(ip);
  const response = NextResponse.json({ ok: true, account: accountId ? await getAccountAsync(accountId) : null });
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

export async function PUT(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const config = await readAuthAsync();
  if (config.enabled) {
    const cookie = cookieToken(request);
    if (!(await verifySessionAsync(cookie))) {
      return NextResponse.json({ error: "需要登录" }, { status: 401 });
    }
  }
  const body = (await request.json().catch(() => ({}))) as {
    enabled?: boolean;
    key?: string;
  };
  if (body.enabled === false) {
    await disableAuthAsync();
    await revokeAllSessionsAsync();
    const response = NextResponse.json({ ok: true, enabled: false });
    response.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }
  if (body.key) {
    if (body.key.length < 6) {
      return NextResponse.json({ error: "密钥至少 6 位" }, { status: 400 });
    }
    await setAccessKeyAsync(body.key);
    await revokeAllSessionsAsync();
    const response = NextResponse.json({ ok: true, enabled: true });
    response.cookies.set(
      AUTH_COOKIE,
      await issueSessionAsync({
        userAgent: request.headers.get("user-agent") ?? "",
        ip: clientIp(request),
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
  if (body.enabled === true) {
    if (!config.hash) {
      return NextResponse.json({ error: "请先设置访问密钥" }, { status: 400 });
    }
    const next = { ...config, enabled: true };
    const { saveAuthAsync } = await import("@/lib/auth");
    await saveAuthAsync(next);
    return NextResponse.json({ ok: true, enabled: true });
  }
  return NextResponse.json({ error: "缺少参数" }, { status: 400 });
}

export async function DELETE(request: Request) {
  const sid = sessionIdFromToken(cookieToken(request));
  if (sid) await revokeSessionAsync(sid);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
