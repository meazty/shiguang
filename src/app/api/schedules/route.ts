import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import {
  readSchedulesAsync,
  saveSchedulesAsync,
  type BackupSchedule,
  type SyncSchedule,
} from "@/lib/schedules";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json(await readSchedulesAsync());
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    backup?: Partial<BackupSchedule>;
    sync?: Partial<SyncSchedule>;
  };
  const view = await saveSchedulesAsync({
    backup: body.backup,
    sync: body.sync,
  });
  return NextResponse.json(view);
}
