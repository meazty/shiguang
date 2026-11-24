import { NextResponse } from "next/server";
import { createBackup, getBackupsDir, listBackups } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    backups: listBackups(),
    dir: getBackupsDir(),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    force?: boolean;
  };
  const created = createBackup(body.force === true);
  return NextResponse.json({ created, backups: listBackups() });
}
