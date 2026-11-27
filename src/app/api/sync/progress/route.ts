import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { readSyncProgress } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({ progress: readSyncProgress() });
}
