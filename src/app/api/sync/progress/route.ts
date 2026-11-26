import { NextResponse } from "next/server";
import { readSyncProgress } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ progress: readSyncProgress() });
}
