import { NextResponse } from "next/server";
import {
  readBackupRetentionAsync,
  saveBackupRetentionAsync,
  type BackupRetention,
} from "@/lib/db";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({ retention: await readBackupRetentionAsync() });
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as Partial<BackupRetention>;
  const retention = await saveBackupRetentionAsync({
    local: Number(body.local),
    remote: Number(body.remote),
  });
  return NextResponse.json({ retention });
}
