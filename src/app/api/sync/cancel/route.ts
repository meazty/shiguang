import { NextResponse } from "next/server";
import { requestSyncCancel } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json({ ok: requestSyncCancel() });
}
