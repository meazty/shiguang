import { NextResponse } from "next/server";
import {
  listSessionsAsync,
  revokeOtherSessionsAsync,
  revokeSessionAsync,
  sessionIdFromToken,
  verifySessionAsync,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function cookieToken(request: Request): string | undefined {
  return request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1];
}

async function authorized(request: Request): Promise<boolean> {
  return verifySessionAsync(cookieToken(request));
}

export async function GET(request: Request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  return NextResponse.json({
    sessions: await listSessionsAsync(cookieToken(request)),
  });
}

export async function DELETE(request: Request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    others?: boolean;
  };
  if (body.others) {
    const count = await revokeOtherSessionsAsync(cookieToken(request));
    return NextResponse.json({ ok: true, count });
  }
  const id = body.id ?? sessionIdFromToken(cookieToken(request));
  if (!id) {
    return NextResponse.json({ error: "缺少会话" }, { status: 400 });
  }
  await revokeSessionAsync(id);
  return NextResponse.json({ ok: true });
}
