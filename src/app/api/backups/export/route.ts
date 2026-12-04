import { NextResponse } from "next/server";
import { databaseProvider } from "@/lib/database-config";
import { getPostgresPool } from "@/lib/db/postgres-pool";
import { denyAdminAsync } from "@/lib/permissions";
import { encryptBackup } from "@/lib/backup-crypto";

export const dynamic = "force-dynamic";

const TABLES: Array<{ table: string; select?: string }> = [
  { table: "meta" },
  { table: "accounts" },
  { table: "account_recovery_codes" },
  { table: "auth_account_attempts" },
  { table: "auth_events" },
  { table: "account_requests" },
  { table: "auth_sessions" },
  { table: "workspaces" },
  { table: "workspace_members" },
  { table: "pages" },
  { table: "page_docs" },
  { table: "page_versions" },
  { table: "page_search", select: "page_id, title, body" },
  { table: "page_permissions" },
  { table: "page_shares" },
  { table: "comments" },
  { table: "page_links" },
  { table: "databases" },
  { table: "database_properties" },
  { table: "database_rows" },
  { table: "database_views" },
  { table: "account_settings" },
  { table: "notifications" },
  { table: "inbox_items" },
  { table: "page_templates" },
  { table: "market_packs" },
  { table: "market_installs" },
  { table: "audit_events" },
  { table: "ai_cache" },
  { table: "auth_attempts" },
  { table: "sync_state" },
  { table: "sync_tombstones" },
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
    for (const entry of TABLES) {
      const columns = entry.select ?? "*";
      const result = await pool.query(
        `SELECT ${columns} FROM ${entry.table}`,
      );
      data[entry.table] = result.rows;
    }
    const json = JSON.stringify(
      {
        format: "shiguang-postgres-json",
        version: 1,
        exportedAt: new Date().toISOString(),
        tables: data,
      },
      null,
      2,
    );
    const password = new URL(request.url).searchParams.get("password");
    if (password) {
      if (password.length < 6) {
        return NextResponse.json(
          { error: "备份密码至少 6 位" },
          { status: 400 },
        );
      }
      const encrypted = encryptBackup(Buffer.from(json, "utf8"), password);
      return new NextResponse(new Uint8Array(encrypted), {
        headers: {
          "content-type": "application/octet-stream",
          "content-disposition": `attachment; filename="shiguang-pg-${new Date()
            .toISOString()
            .slice(0, 10)}.sgb"`,
        },
      });
    }
    return new NextResponse(json, {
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
