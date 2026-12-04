import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import {
  createBackup,
  getBackupsDir,
  listBackups,
  readBackupRetentionAsync,
  restoreBackup,
} from "@/lib/db";
import { nowIso } from "@/lib/db";
import { resolveRemoteStoreAsync } from "@/lib/backup-remote";
import { databaseProvider } from "@/lib/database-config";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const REMOTE_NAME = /^backups\/shiguang-\d{4}-\d{2}-\d{2}\.db$/;

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const store = await resolveRemoteStoreAsync();
  if (!store) {
    return NextResponse.json({ configured: false, items: [] });
  }
  try {
    const items = (await store.list("backups/", 60))
      .filter((item) => REMOTE_NAME.test(item.key))
      .map((item) => ({
        key: item.key,
        name: item.key.split("/").pop() ?? item.key,
        size: item.size,
        updatedAt: item.updatedAt,
      }))
      .sort((a, b) => (a.name < b.name ? 1 : -1));
    return NextResponse.json({
      configured: true,
      provider: store.provider,
      items,
    });
  } catch (error) {
    return NextResponse.json(
      {
        configured: true,
        provider: store.provider,
        items: [],
        error: (error as Error).message,
      },
      { status: 502 },
    );
  }
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    action?: "upload" | "restore" | "delete";
    key?: string;
  };
  const store = await resolveRemoteStoreAsync();
  if (!store) {
    return NextResponse.json(
      { error: "尚未配置云端备份（S3 或 WebDAV）" },
      { status: 400 },
    );
  }

  if (body.action !== "delete" && databaseProvider() === "postgres") {
    return NextResponse.json(
      { error: "PostgreSQL 模式请使用 JSON 导出备份" },
      { status: 400 },
    );
  }

  if (body.action === "upload") {
    if (!createBackup(true)) {
      return NextResponse.json({ error: "本地快照创建失败" }, { status: 500 });
    }
    const latest = listBackups()[0];
    if (!latest) {
      return NextResponse.json({ error: "没有可上传的备份" }, { status: 500 });
    }
    try {
      const data = await fs.promises.readFile(
        path.join(getBackupsDir(), latest.name),
      );
      const key = `backups/${latest.name}`;
      await store.put(key, data, "application/x-sqlite3");
      const keep = (await readBackupRetentionAsync()).remote;
      const old = (await store.list("backups/", 100))
        .filter((item) => REMOTE_NAME.test(item.key))
        .sort((a, b) => (a.key < b.key ? 1 : -1))
        .slice(keep);
      for (const item of old) {
        try {
          await store.remove(item.key);
        } catch {
          /* pruning is best-effort */
        }
      }
      return NextResponse.json({
        ok: true,
        key,
        provider: store.provider,
        size: data.length,
        pruned: old.length,
        uploadedAt: nowIso(),
      });
    } catch (error) {
      return NextResponse.json(
        { error: `上传失败：${(error as Error).message}` },
        { status: 502 },
      );
    }
  }

  if (body.action === "restore") {
    const key = body.key ?? "";
    if (!REMOTE_NAME.test(key)) {
      return NextResponse.json({ error: "备份名称不合法" }, { status: 400 });
    }
    const name = key.split("/").pop()!;
    try {
      const object = await store.get(key);
      if (!object) {
        return NextResponse.json({ error: "远端备份不存在" }, { status: 404 });
      }
      const target = path.join(getBackupsDir(), name);
      await fs.promises.mkdir(getBackupsDir(), { recursive: true });
      await fs.promises.writeFile(target, object.body);
      const check = new DatabaseSync(target, { readOnly: true });
      const rows = check.prepare("PRAGMA integrity_check").all() as Array<{
        integrity_check?: string;
      }>;
      check.close();
      if (rows[0]?.integrity_check !== "ok") {
        return NextResponse.json(
          { error: "远端备份完整性检查未通过" },
          { status: 400 },
        );
      }
      if (!restoreBackup(name)) {
        return NextResponse.json({ error: "恢复失败" }, { status: 500 });
      }
      await logAudit({
        action: "backup.restore",
        detail: `${key}（${store.provider}，审计已回滚至备份时刻）`,
        actor: (await accountForRequestAsync(request))?.username,
      });
      return NextResponse.json({ ok: true, name });
    } catch (error) {
      return NextResponse.json(
        { error: `恢复失败：${(error as Error).message}` },
        { status: 502 },
      );
    }
  }

  if (body.action === "delete") {
    const key = body.key ?? "";
    if (!REMOTE_NAME.test(key)) {
      return NextResponse.json({ error: "备份名称不合法" }, { status: 400 });
    }
    try {
      await store.remove(key);
      return NextResponse.json({ ok: true });
    } catch (error) {
      return NextResponse.json(
        { error: `删除失败：${(error as Error).message}` },
        { status: 502 },
      );
    }
  }

  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
