import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  createBackup,
  getBackupsDir,
  listBackups,
  restoreBackup,
} from "@/lib/db";
import { databaseProvider } from "@/lib/database-config";
import { denyAdminAsync } from "@/lib/permissions";
import { decryptBackup, encryptBackup } from "@/lib/backup-crypto";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() === "postgres") {
    return NextResponse.json(
      { error: "PostgreSQL 模式请使用加密 JSON 导出" },
      { status: 400 },
    );
  }
  const password = new URL(request.url).searchParams.get("password") ?? "";
  if (password.length < 6) {
    return NextResponse.json({ error: "备份密码至少 6 位" }, { status: 400 });
  }
  createBackup(true);
  const latest = listBackups()[0];
  if (!latest) {
    return NextResponse.json({ error: "无法生成快照" }, { status: 500 });
  }
  const raw = await fs.readFile(path.join(getBackupsDir(), latest.name));
  const encrypted = encryptBackup(raw, password);
  return new NextResponse(new Uint8Array(encrypted), {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="shiguang-${new Date()
        .toISOString()
        .slice(0, 10)}.sgb"`,
    },
  });
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() === "postgres") {
    return NextResponse.json(
      { error: "PostgreSQL 模式请使用加密 JSON 恢复" },
      { status: 400 },
    );
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const password = String(form?.get("password") ?? "");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "缺少备份文件" }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "备份密码至少 6 位" }, { status: 400 });
  }
  if (file.size > 200 * 1024 * 1024) {
    return NextResponse.json({ error: "备份文件过大" }, { status: 413 });
  }
  let plain: Buffer;
  try {
    plain = decryptBackup(Buffer.from(await file.arrayBuffer()), password);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
  const name = "shiguang-1970-01-01.db";
  const target = path.join(getBackupsDir(), name);
  await fs.mkdir(getBackupsDir(), { recursive: true });
  await fs.writeFile(target, plain);
  const restored = restoreBackup(name);
  await fs.rm(target, { force: true });
  if (!restored) {
    return NextResponse.json({ error: "恢复失败" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
