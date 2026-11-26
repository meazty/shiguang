import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  createBackup,
  getBackupsDir,
  listBackups,
  readBackupRetention,
  restoreBackup,
} from "@/lib/db";
import {
  deleteObject,
  getObject,
  listObjects,
  putObject,
  readStorageConfig,
  s3Ready,
} from "@/lib/s3";
import { nowIso } from "@/lib/db";

export const dynamic = "force-dynamic";

const REMOTE_NAME = /^backups\/shiguang-\d{4}-\d{2}-\d{2}\.db$/;

export async function GET() {
  const config = readStorageConfig();
  if (!s3Ready(config)) {
    return NextResponse.json({ configured: false, items: [] });
  }
  try {
    const items = (await listObjects("backups/", 60))
      .filter((item) => REMOTE_NAME.test(item.key))
      .map((item) => ({
        key: item.key,
        name: item.key.split("/").pop() ?? item.key,
        size: item.size,
        updatedAt: item.updatedAt,
      }))
      .sort((a, b) => (a.name < b.name ? 1 : -1));
    return NextResponse.json({ configured: true, items });
  } catch (error) {
    return NextResponse.json(
      { configured: true, items: [], error: (error as Error).message },
      { status: 502 },
    );
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    action?: "upload" | "restore" | "delete";
    key?: string;
  };
  const config = readStorageConfig();
  if (!s3Ready(config)) {
    return NextResponse.json(
      { error: "尚未配置 S3 文件存储" },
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
      await putObject(key, data, "application/x-sqlite3");
      const keep = readBackupRetention().remote;
      const old = (await listObjects("backups/", 100))
        .filter((item) => REMOTE_NAME.test(item.key))
        .sort((a, b) => (a.key < b.key ? 1 : -1))
        .slice(keep);
      for (const item of old) {
        try {
          await deleteObject(item.key);
        } catch {
          /* pruning is best-effort */
        }
      }
      return NextResponse.json({
        ok: true,
        key,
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
      const object = await getObject(key);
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
      await deleteObject(key);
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
