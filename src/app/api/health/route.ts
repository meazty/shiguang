import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/app-meta";
import { accountForTokenAsync } from "@/lib/accounts";
import { checkDatabase, databaseStatus } from "@/lib/database-config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const health = await checkDatabase();
  const token = request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1];
  const account = await accountForTokenAsync(token).catch(() => null);
  const privileged = account?.role === "owner";
  const status = databaseStatus();
  return NextResponse.json(
    {
      ok: health.ok,
      version: APP_VERSION,
      time: new Date().toISOString(),
      ...(privileged
        ? {
            provider: status.provider,
            runtime: status.runtime,
            detail: health.detail,
            schema: health.schema,
          }
        : {}),
    },
    { status: health.ok ? 200 : 503 },
  );
}
