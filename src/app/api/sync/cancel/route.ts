import { NextResponse } from "next/server";
import { denyAdmin } from "@/lib/permissions";
import { requestSyncCancel } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = denyAdmin(request);
  if (denied) return denied;
  return NextResponse.json({ ok: requestSyncCancel() });
}
