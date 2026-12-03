import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import {
  clearWebdavConfigAsync,
  readWebdavConfigAsync,
  saveWebdavConfigAsync,
  testWebdav,
  webdavReady,
  type WebdavConfig,
} from "@/lib/webdav";

export const dynamic = "force-dynamic";

function view(config: WebdavConfig) {
  return {
    configured: webdavReady(config),
    url: config.url,
    username: config.username,
    hasPassword: config.password.length > 0,
  };
}

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json(view(await readWebdavConfigAsync()));
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    action?: "save" | "test";
    url?: string;
    username?: string;
    password?: string;
  };
  const current = await readWebdavConfigAsync();
  const candidate: WebdavConfig = {
    url: typeof body.url === "string" ? body.url.trim() : current.url,
    username:
      typeof body.username === "string" ? body.username : current.username,
    password:
      typeof body.password === "string" && body.password.length > 0
        ? body.password
        : current.password,
  };
  if (!webdavReady(candidate)) {
    return NextResponse.json(
      { error: "请填写以 http:// 或 https:// 开头的 WebDAV 地址" },
      { status: 400 },
    );
  }
  if (body.action === "test") {
    try {
      await testWebdav(candidate);
      return NextResponse.json({ ok: true });
    } catch (error) {
      return NextResponse.json(
        { error: (error as Error).message },
        { status: 502 },
      );
    }
  }
  const saved = await saveWebdavConfigAsync({
    url: candidate.url,
    username: candidate.username,
    password: candidate.password,
  });
  return NextResponse.json({ ok: true, ...view(saved) });
}

export async function DELETE(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  await clearWebdavConfigAsync();
  return NextResponse.json({ ok: true, configured: false });
}
