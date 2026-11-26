import { NextResponse } from "next/server";
import {
  readBackupRetention,
  saveBackupRetention,
  type BackupRetention,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ retention: readBackupRetention() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Partial<BackupRetention>;
  const retention = saveBackupRetention({
    local: Number(body.local),
    remote: Number(body.remote),
  });
  return NextResponse.json({ retention });
}
