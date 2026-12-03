import { NextResponse } from "next/server";
import { createBackup, getBackupsDir, listBackups } from "@/lib/db";
import { denyAdminAsync } from "@/lib/permissions";
import { databaseProvider } from "@/lib/database-config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({
    backups: listBackups(),
    dir: getBackupsDir(),
  });
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() === "postgres") {
    return NextResponse.json(
      { error: "PostgreSQL 模式请使用 JSON 导出备份" },
      { status: 400 },
    );
  }
  const body = (await request.json().catch(() => ({}))) as {
    force?: boolean;
  };
  const created = createBackup(body.force === true);
  return NextResponse.json({ created, backups: listBackups() });
}
