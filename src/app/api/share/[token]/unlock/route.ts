import { NextResponse } from "next/server";
import {
  getShareByToken,
  shareCookieName,
  shareCookieValue,
  verifyShareKey,
} from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const share = getShareByToken(token);
  if (!share) return NextResponse.json({ error: "链接不存在" }, { status: 404 });
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return NextResponse.json({ error: "链接已过期" }, { status: 410 });
  }
  if (!share.hasKey) return NextResponse.json({ ok: true });
  const body = (await request.json().catch(() => ({}))) as { key?: string };
  if (!body.key || !verifyShareKey(token, body.key)) {
    return NextResponse.json({ error: "访问密钥不正确" }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(shareCookieName(token), shareCookieValue(token), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
