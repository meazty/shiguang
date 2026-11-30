import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/app-meta";
import { checkDatabase, databaseStatus } from "@/lib/database-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await checkDatabase();
  const status = databaseStatus();
  return NextResponse.json(
    {
      ok: health.ok,
      version: APP_VERSION,
      provider: status.provider,
      runtime: status.runtime,
      detail: health.detail,
      schema: health.schema,
      time: new Date().toISOString(),
    },
    { status: health.ok ? 200 : 503 },
  );
}
