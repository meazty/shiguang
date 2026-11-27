import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { databaseProvider } from "@/lib/database-config";
import { requestSyncCancel } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() === "postgres") {
    return NextResponse.json({ error: "PostgreSQL 模式暂不支持同步" }, { status: 501 });
  }
  return NextResponse.json({ ok: requestSyncCancel() });
}
