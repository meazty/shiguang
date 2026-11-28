import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { databaseProvider } from "@/lib/database-config";
import { getPostgresPool } from "@/lib/db/postgres-pool";
import {
  ensurePostgresMigrationsAsync,
  postgresMigrationStatusAsync,
} from "@/lib/db/postgres-migrate";

export const dynamic = "force-dynamic";

function unavailable() {
  return NextResponse.json(
    { error: "当前不是 PostgreSQL 运行时" },
    { status: 400 },
  );
}

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() !== "postgres") return unavailable();
  return NextResponse.json(
    await postgresMigrationStatusAsync(getPostgresPool()),
  );
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() !== "postgres") return unavailable();
  return NextResponse.json(
    await ensurePostgresMigrationsAsync(getPostgresPool()),
  );
}
