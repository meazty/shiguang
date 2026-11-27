import { NextResponse } from "next/server";
import { restoreBackup } from "@/lib/db";
import { denyAdminAsync } from "@/lib/permissions";
import { databaseProvider } from "@/lib/database-config";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as { name?: string };
  if (!body.name) {
    return NextResponse.json({ error: "缺少备份文件名" }, { status: 400 });
  }

  const restored = restoreBackup(body.name);
  if (!restored) {
    return NextResponse.json({ error: "恢复失败" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
