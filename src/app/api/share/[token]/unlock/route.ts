import { NextResponse } from "next/server";
import {
  asyncGetShareByToken,
  asyncShareCookieValue,
  asyncVerifyShareKey,
} from "@/lib/pages-async";
import { clientIp, isSecureRequest } from "@/lib/request-security";

function shareCookieName(token: string): string {
  return `sg_share_${token}`;
}

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

const WINDOW_MS = 10 * 60_000;
const MAX_FAILURES = 10;
const failures = new Map<string, number[]>();

function tooManyFailures(key: string): boolean {
  const now = Date.now();
  const recent = (failures.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length === 0) failures.delete(key);
  else failures.set(key, recent);
  return recent.length >= MAX_FAILURES;
}

function recordFailure(key: string): void {
  const now = Date.now();
  const recent = (failures.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  recent.push(now);
  failures.set(key, recent);
}

export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const share = await asyncGetShareByToken(token);
  if (!share) return NextResponse.json({ error: "链接不存在" }, { status: 404 });
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return NextResponse.json({ error: "链接已过期" }, { status: 410 });
  }
  if (!share.hasKey) return NextResponse.json({ ok: true });
  const attemptKey = `${token}:${clientIp(request)}`;
  if (tooManyFailures(attemptKey)) {
    return NextResponse.json(
      { error: "尝试次数过多，请稍后再试" },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => ({}))) as { key?: string };
  if (!body.key || !(await asyncVerifyShareKey(token, body.key))) {
    recordFailure(attemptKey);
    return NextResponse.json({ error: "访问密钥不正确" }, { status: 401 });
  }
  failures.delete(attemptKey);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    shareCookieName(token),
    await asyncShareCookieValue(token),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    },
  );
  return response;
}
