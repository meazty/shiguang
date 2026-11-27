import { NextResponse } from "next/server";
import { databaseProvider } from "@/lib/database-config";
import { getPostgresPool } from "@/lib/db/postgres-pool";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const TABLES = [
  "meta",
  "accounts",
  "auth_sessions",
  "workspaces",
  "workspace_members",
  "pages",
  "page_docs",
  "page_versions",
  "page_shares",
  "page_permissions",
  "comments",
  "page_links",
  "account_settings",
  "notifications",
  "audit_events",
];

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() !== "postgres") {
    return NextResponse.json(
      { error: "SQLite 模式请使用文件备份" },
      { status: 400 },
    );
  }
  try {
    const pool = getPostgresPool();
    const data: Record<string, unknown[]> = {};
    for (const table of TABLES) {
      const result = await pool.query(`SELECT * FROM ${table}`);
      data[table] = result.rows;
    }
    const body = JSON.stringify(
      {
        format: "shiguang-postgres-json",
        version: 1,
        exportedAt: new Date().toISOString(),
        tables: data,
      },
      null,
      2,
    );
    return new NextResponse(body, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="shiguang-pg-${new Date()
          .toISOString()
          .slice(0, 10)}.json"`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 },
    );
  }
}
