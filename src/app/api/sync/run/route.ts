import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { databaseProvider } from "@/lib/database-config";
import { runSync } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() === "postgres") {
    return NextResponse.json({ error: "PostgreSQL 模式暂不支持同步" }, { status: 501 });
  }
  try {
    const report = await runSync();
    return NextResponse.json({ report });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
