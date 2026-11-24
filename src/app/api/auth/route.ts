import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  disableAuth,
  issueSession,
  readAuth,
  setAccessKey,
  verifyKey,
  verifySession,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function secure(request: Request) {
  return new URL(request.url).protocol === "https:";
}

export async function GET(request: Request) {
  const config = readAuth();
  return NextResponse.json({
    enabled: config.enabled,
    authenticated: !config.enabled || verifySession(request.headers.get("cookie")?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1]),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { key?: string };
  if (!body.key || !verifyKey(body.key)) {
    return NextResponse.json({ error: "访问密钥不正确" }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, issueSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: secure(request),
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
  return response;
}

export async function PUT(request: Request) {
  const config = readAuth();
  if (config.enabled) {
    const cookie = request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1];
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
    const response = NextResponse.json({ ok: true, enabled: false });
    response.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }
  if (body.key) {
    if (body.key.length < 6) {
      return NextResponse.json({ error: "密钥至少 6 位" }, { status: 400 });
    }
    setAccessKey(body.key);
    const response = NextResponse.json({ ok: true, enabled: true });
    response.cookies.set(AUTH_COOKIE, issueSession(), {
      httpOnly: true,
      sameSite: "lax",
      secure: secure(request),
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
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

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
