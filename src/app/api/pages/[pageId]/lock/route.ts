import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { asyncGetPage } from "@/lib/pages-async";
import {
  clearPageLockAsync,
  issuePageUnlockAsync,
  pageUnlockCookieName,
  pageUnlockMaxAge,
  setPageLockAsync,
  verifyPagePasswordAsync,
  verifyRecoveryCodeAsync,
} from "@/lib/page-lock";
import { denyWriteAsync } from "@/lib/permissions";
import { isSecureRequest } from "@/lib/request-security";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const page = await asyncGetPage(pageId);
  if (!page) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "lock" | "unlock" | "remove" | "relock" | "recover";
    password?: string;
    hint?: string;
    code?: string;
  };
  const action = body.action;
  const password = body.password ?? "";
  const store = await cookies();
  const name = pageUnlockCookieName(pageId);
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureRequest(request),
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
    const recoveryCode = await setPageLockAsync(pageId, password, body.hint ?? null);
    store.set(name, await issuePageUnlockAsync(pageId), cookieOptions);
    return NextResponse.json({ ok: true, locked: true, recoveryCode });
  }

  if (action === "unlock") {
    if (!page.locked) {
      return NextResponse.json({ ok: true, locked: false });
    }
    if (!await verifyPagePasswordAsync(pageId, password)) {
      return NextResponse.json({ error: "密码不正确" }, { status: 401 });
    }
    store.set(name, await issuePageUnlockAsync(pageId), cookieOptions);
    return NextResponse.json({ ok: true, locked: true });
  }

  if (action === "recover") {
    if (!await verifyRecoveryCodeAsync(pageId, body.code ?? "")) {
      return NextResponse.json({ error: "恢复码不正确" }, { status: 401 });
    }
    await clearPageLockAsync(pageId);
    store.set(name, "", { ...cookieOptions, maxAge: 0 });
    return NextResponse.json({ ok: true, locked: false });
  }

  if (action === "remove") {
    if (page.locked && !await verifyPagePasswordAsync(pageId, password)) {
      return NextResponse.json({ error: "密码不正确" }, { status: 401 });
    }
    await clearPageLockAsync(pageId);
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
