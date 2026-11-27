import { NextResponse } from "next/server";
import { denyAdmin } from "@/lib/permissions";
import { readSyncProgress } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = denyAdmin(request);
  if (denied) return denied;
  return NextResponse.json({ progress: readSyncProgress() });
}
