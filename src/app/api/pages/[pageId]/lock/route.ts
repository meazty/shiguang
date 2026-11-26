import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPage } from "@/lib/pages";
import {
  clearPageLock,
  issuePageUnlock,
  pageUnlockCookieName,
  pageUnlockMaxAge,
  setPageLock,
  verifyPagePassword,
} from "@/lib/page-lock";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const page = getPage(pageId);
  if (!page) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "lock" | "unlock" | "remove" | "relock";
    password?: string;
    hint?: string;
  };
  const action = body.action;
  const password = body.password ?? "";
  const store = await cookies();
  const name = pageUnlockCookieName(pageId);
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: pageUnlockMaxAge,
  };

  if (action === "lock") {
    if (page.locked) {
      return NextResponse.json({ error: "页面已经锁定" }, { status: 409 });
    }
    if (password.length < 4) {
      return NextResponse.json({ error: "密码至少 4 位" }, { status: 400 });
    }
    setPageLock(pageId, password, body.hint ?? null);
    store.set(name, issuePageUnlock(pageId), cookieOptions);
    return NextResponse.json({ ok: true, locked: true });
  }

  if (action === "unlock") {
    if (!page.locked) {
      return NextResponse.json({ ok: true, locked: false });
    }
    if (!verifyPagePassword(pageId, password)) {
      return NextResponse.json({ error: "密码不正确" }, { status: 401 });
    }
    store.set(name, issuePageUnlock(pageId), cookieOptions);
    return NextResponse.json({ ok: true, locked: true });
  }

  if (action === "remove") {
    if (page.locked && !verifyPagePassword(pageId, password)) {
      return NextResponse.json({ error: "密码不正确" }, { status: 401 });
    }
    clearPageLock(pageId);
    store.set(name, "", { ...cookieOptions, maxAge: 0 });
    return NextResponse.json({ ok: true, locked: false });
  }

  if (action === "relock") {
    if (!page.locked) {
      return NextResponse.json({ ok: true, locked: false });
    }
    store.set(name, "", { ...cookieOptions, maxAge: 0 });
    return NextResponse.json({ ok: true, locked: true });
  }

  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
