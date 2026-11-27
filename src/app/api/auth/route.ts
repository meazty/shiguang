import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  disableAuth,
  clearAuthFailures,
  issueSession,
  rateLimitStatus,
  readAuth,
  recordAuthFailure,
  revokeAllSessions,
  revokeSession,
  sessionIdFromToken,
  setAccessKey,
  verifyKey,
  verifySession,
} from "@/lib/auth";
import { ensureOwnerAccount, getAccount, verifyAccount } from "@/lib/accounts";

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
  const config = readAuth();
  return NextResponse.json({
    enabled: config.enabled,
    authenticated: !config.enabled || verifySession(cookieToken(request)),
  });
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = rateLimitStatus(ip);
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
    const account = verifyAccount(body.username, body.password ?? "");
    if (!account) {
      recordAuthFailure(ip);
      return NextResponse.json(
        { error: "用户名或密码不正确" },
        { status: 401 },
      );
    }
    accountId = account.id;
  } else {
    if (!body.key || !verifyKey(body.key)) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "访问密钥不正确" }, { status: 401 });
    }
    accountId = ensureOwnerAccount().id;
  }
  clearAuthFailures(ip);
  const response = NextResponse.json({ ok: true, account: accountId ? getAccount(accountId) : null });
  response.cookies.set(
    AUTH_COOKIE,
    issueSession({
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
  const config = readAuth();
  if (config.enabled) {
    const cookie = cookieToken(request);
    if (!verifySession(cookie)) {
      return NextResponse.json({ error: "需要登录" }, { status: 401 });
    }
  }
  const body = (await request.json().catch(() => ({}))) as {
    enabled?: boolean;
    key?: string;
  };
  if (body.enabled === false) {
    disableAuth();
    revokeAllSessions();
    const response = NextResponse.json({ ok: true, enabled: false });
    response.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }
  if (body.key) {
    if (body.key.length < 6) {
      return NextResponse.json({ error: "密钥至少 6 位" }, { status: 400 });
    }
    setAccessKey(body.key);
    revokeAllSessions();
    const response = NextResponse.json({ ok: true, enabled: true });
    response.cookies.set(
      AUTH_COOKIE,
      issueSession({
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
    const { saveAuth } = await import("@/lib/auth");
    saveAuth(next);
    return NextResponse.json({ ok: true, enabled: true });
  }
  return NextResponse.json({ error: "缺少参数" }, { status: 400 });
}

export async function DELETE(request: Request) {
  const sid = sessionIdFromToken(cookieToken(request));
  if (sid) revokeSession(sid);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
