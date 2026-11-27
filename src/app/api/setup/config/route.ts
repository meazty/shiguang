import { NextResponse } from "next/server";
import { Pool } from "pg";
import {
  installConfigPath,
  writeInstallConfig,
} from "@/lib/database-config";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    provider?: "sqlite" | "postgres";
    databaseUrl?: string;
    pgEnabled?: boolean;
  };
  if (body.provider === "sqlite") {
    writeInstallConfig({ provider: "sqlite" });
    return NextResponse.json({
      ok: true,
      provider: "sqlite",
      restartRequired: true,
      path: installConfigPath(),
    });
  }
  if (body.provider !== "postgres" || !body.databaseUrl?.trim()) {
    return NextResponse.json({ error: "缺少 PostgreSQL 连接串" }, { status: 400 });
  }
  const url = body.databaseUrl.trim();
  try {
    const pool = new Pool({
      connectionString: url,
      connectionTimeoutMillis: 10_000,
      max: 1,
    });
    const check = await pool.query(
      `SELECT to_regclass('public.accounts') AS accounts,
              to_regclass('public.pages') AS pages,
              to_regclass('public.page_search') AS page_search`,
    );
    await pool.end();
    const row = check.rows[0] as Record<string, unknown>;
    if (!row.accounts || !row.pages) {
      return NextResponse.json(
        { error: "数据库中缺少拾光表结构，请先执行 schema" },
        { status: 400 },
      );
    }
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "连接失败" },
      { status: 400 },
    );
  }
  writeInstallConfig({
    provider: "postgres",
    databaseUrl: url,
    pgEnabled: body.pgEnabled !== false,
  });
  return NextResponse.json({
    ok: true,
    provider: "postgres",
    restartRequired: true,
    path: installConfigPath(),
  });
}
