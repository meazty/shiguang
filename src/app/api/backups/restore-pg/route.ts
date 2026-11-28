import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { databaseProvider } from "@/lib/database-config";
import { getDataDir } from "@/lib/db";
import { getPostgresPool } from "@/lib/db/postgres-pool";
import { denyAdminAsync } from "@/lib/permissions";
import { decryptBackup, isEncryptedBackup } from "@/lib/backup-crypto";

export const dynamic = "force-dynamic";

const ORDER = [
  "meta",
  "accounts",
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
    for (const table of ORDER) {
      const rows = dump.tables[table] ?? [];
      if (rows.length === 0) continue;
      const columns = (
        await client.query(
          "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1",
          [table],
        )
      ).rows.map((row) => String(row.column_name));
      const allowed = new Set(columns);
      for (const row of rows) {
        const keys = Object.keys(row).filter((key) => allowed.has(key));
        if (keys.length === 0) continue;
        const placeholders = keys.map((_, index) => `$${index + 1}`).join(", ");
        await client.query(
          `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${placeholders})`,
          keys.map((key) => row[key]),
        );
      }
    }
    await client.query("COMMIT");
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
