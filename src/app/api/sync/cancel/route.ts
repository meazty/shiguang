import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { requestSyncCancel } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({ ok: requestSyncCancel() });
}
