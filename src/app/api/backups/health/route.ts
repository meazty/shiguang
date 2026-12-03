import { NextResponse } from "next/server";
import { checkDatabaseHealth, listBackups } from "@/lib/db";
import { accountForTokenAsync } from "@/lib/accounts";
import { databaseProvider } from "@/lib/database-config";
import { getPostgresPool } from "@/lib/db/postgres-pool";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const token = request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1];
  const account = await accountForTokenAsync(token).catch(() => null);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (databaseProvider() !== "postgres") {
    return NextResponse.json(checkDatabaseHealth());
  }
  try {
    const pool = getPostgresPool();
    const ping = await pool.query("SELECT 1 AS ok");
    const count = await pool.query("SELECT COUNT(*)::int AS count FROM pages");
    return NextResponse.json({
      ok: Boolean(ping.rows[0]?.ok),
      integrity: "postgres",
      pages: Number(count.rows[0]?.count ?? 0),
      latestBackup: listBackups()[0] ?? null,
      backupIntegrity: null,
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      integrity: (error as Error).message,
      pages: 0,
      latestBackup: null,
      backupIntegrity: null,
    });
  }
}
