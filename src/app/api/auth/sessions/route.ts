import { NextResponse } from "next/server";
import {
  listSessions,
  revokeOtherSessions,
  revokeSession,
  sessionIdFromToken,
  verifySession,
} from "@/lib/auth";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

function cookieToken(request: Request): string | undefined {
  return request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1];
}

function authorized(request: Request): boolean {
  return verifySession(cookieToken(request));
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  return NextResponse.json({
    sessions: listSessions(cookieToken(request)),
  });
}

export async function DELETE(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    others?: boolean;
  };
  if (body.others) {
    const count = revokeOtherSessions(cookieToken(request));
    return NextResponse.json({ ok: true, count });
  }
  const id = body.id ?? sessionIdFromToken(cookieToken(request));
  if (!id) {
    return NextResponse.json({ error: "缺少会话" }, { status: 400 });
  }
  revokeSession(id);
  return NextResponse.json({ ok: true });
}
