import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import { databaseProvider } from "@/lib/database-config";
import { getDataDir } from "@/lib/db";
import { getPostgresPool } from "@/lib/db/postgres-pool";
import { denyAdminAsync } from "@/lib/permissions";
import { decryptBackup, isEncryptedBackup } from "@/lib/backup-crypto";

export const dynamic = "force-dynamic";

const ORDER = [
  "meta",
  "accounts",
  "account_recovery_codes",
  "auth_account_attempts",
  "auth_events",
  "account_requests",
  "auth_sessions",
  "workspaces",
  "workspace_members",
  "pages",
  "page_docs",
  "page_versions",
  "page_search",
  "page_permissions",
  "page_shares",
  "comments",
  "page_links",
  "databases",
  "database_properties",
  "database_rows",
  "database_views",
  "account_settings",
  "notifications",
  "inbox_items",
  "page_templates",
  "market_packs",
  "market_installs",
  "audit_events",
  "ai_cache",
  "auth_attempts",
  "sync_state",
  "sync_tombstones",
];

/** Insert parents before children so self-referencing FKs hold. */
function sortPages(
  rows: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  const emitted = new Set<string>();
  const ordered: Array<Record<string, unknown>> = [];
  let guard = rows.length + 1;
  while (ordered.length < rows.length && guard > 0) {
    guard -= 1;
    for (const row of rows) {
      const id = String(row.id);
      if (emitted.has(id)) continue;
      const parentId = row.parent_id ? String(row.parent_id) : null;
      if (parentId && byId.has(parentId) && !emitted.has(parentId)) continue;
      emitted.add(id);
      ordered.push(row);
    }
  }
  return ordered;
}

type Dump = {
  format?: string;
  version?: number;
  tables?: Record<string, Array<Record<string, unknown>>>;
};

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() !== "postgres") {
    return NextResponse.json(
      { error: "仅 PostgreSQL 模式使用 JSON 恢复" },
      { status: 400 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "无法解析上传内容" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少备份文件" }, { status: 400 });
  }
  if (file.size > 80 * 1024 * 1024) {
    return NextResponse.json({ error: "备份文件超过 80MB" }, { status: 413 });
  }

  let dump: Dump;
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    let text: string;
    if (isEncryptedBackup(bytes)) {
      const password = String(form.get("password") ?? "");
      if (password.length < 6) {
        return NextResponse.json(
          { error: "加密备份需要密码" },
          { status: 400 },
        );
      }
      text = decryptBackup(bytes, password).toString("utf8");
    } else {
      text = bytes.toString("utf8");
    }
    dump = JSON.parse(text) as Dump;
  } catch {
    return NextResponse.json(
      { error: "不是有效 JSON，或加密备份密码不正确" },
      { status: 400 },
    );
  }
  if (
    dump.format !== "shiguang-postgres-json" ||
    dump.version !== 1 ||
    !dump.tables
  ) {
    return NextResponse.json({ error: "备份格式不匹配" }, { status: 400 });
  }

  const pool = getPostgresPool();
  const actor = (await accountForRequestAsync(request))?.username;
  const client = await pool.connect();
  const snapshot = path.join(
    getDataDir(),
    "backups",
    `pre-restore-${Date.now()}.json`,
  );
  try {
    await fs.mkdir(path.dirname(snapshot), { recursive: true });
    await fs.writeFile(snapshot, JSON.stringify(dump), "utf8");
  } catch {
    client.release();
    return NextResponse.json({ error: "无法写入恢复前快照" }, { status: 500 });
  }

  try {
    await client.query("BEGIN");
    await client.query(
      `TRUNCATE ${ORDER.join(", ")} RESTART IDENTITY CASCADE`,
    );
    const idsOf = (table: string, key = "id") =>
      new Set((dump.tables![table] ?? []).map((row) => String(row[key])));
    const accountIds = idsOf("accounts");
    const workspaceIds = idsOf("workspaces");
    const pageIds = idsOf("pages");
    const databaseIds = idsOf("databases");

    const pageRefTables = new Set([
      "page_docs",
      "page_versions",
      "page_search",
      "page_permissions",
      "page_shares",
      "comments",
      "sync_state",
      "databases",
    ]);

    for (const table of ORDER) {
      const rows = dump.tables[table] ?? [];
      if (rows.length === 0) continue;
      const columnInfo = (
        await client.query(
          `SELECT column_name, data_type FROM information_schema.columns
           WHERE table_schema='public' AND table_name=$1
             AND is_generated = 'NEVER'`,
          [table],
        )
      ).rows as Array<{ column_name: string; data_type: string }>;
      const columnTypes = new Map(
        columnInfo.map((row) => [row.column_name, row.data_type]),
      );
      const allowed = new Set(columnTypes.keys());
      // pg decodes jsonb into JS values; re-insert them as JSON text.
      const encode = (key: string, value: unknown) =>
        columnTypes.get(key) === "jsonb" && value !== null && typeof value === "object"
          ? JSON.stringify(value)
          : value;
      const source = table === "pages" ? sortPages(rows) : rows;
      for (const rawRow of source) {
        let row = rawRow;
        if (table === "pages") {
          if (row.workspace_id && !workspaceIds.has(String(row.workspace_id))) {
            row = { ...row, workspace_id: null };
          }
          if (row.parent_id && !pageIds.has(String(row.parent_id))) {
            row = { ...row, parent_id: null };
          }
        } else if (table === "workspace_members") {
          if (!workspaceIds.has(String(row.workspace_id))) continue;
          if (row.account_id && !accountIds.has(String(row.account_id))) {
            row = { ...row, account_id: null };
          }
        } else if (pageRefTables.has(table)) {
          if (!pageIds.has(String(row.page_id))) continue;
        } else if (table === "page_links") {
          if (
            !pageIds.has(String(row.source_id)) ||
            !pageIds.has(String(row.target_id))
          ) {
            continue;
          }
        } else if (
          table === "database_properties" ||
          table === "database_rows" ||
          table === "database_views"
        ) {
          if (!databaseIds.has(String(row.database_id))) continue;
        } else if (table === "account_settings") {
          if (!accountIds.has(String(row.account_id))) continue;
        } else if (table === "notifications") {
          if (row.account_id && !accountIds.has(String(row.account_id))) {
            row = { ...row, account_id: null };
          }
          if (row.page_id && !pageIds.has(String(row.page_id))) {
            row = { ...row, page_id: null };
          }
        }
        const keys = Object.keys(row).filter((key) => allowed.has(key));
        if (keys.length === 0) continue;
        const placeholders = keys.map((_, index) => `$${index + 1}`).join(", ");
        await client.query(
          `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${placeholders})`,
          keys.map((key) => encode(key, row[key])),
        );
      }
    }
    if (!dump.tables["page_search"]) {
      await client.query(
        `INSERT INTO page_search (page_id, title, body)
         SELECT p.id, p.title, '' FROM pages p
         ON CONFLICT (page_id) DO NOTHING`,
      );
    }
    await client.query("COMMIT");
    await logAudit({
      action: "backup.restore",
      detail: `${file.name}（审计已回滚至备份时刻）`,
      actor,
    });
    return NextResponse.json({ ok: true, snapshot, tables: ORDER.length });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 },
    );
  } finally {
    client.release();
  }
}
