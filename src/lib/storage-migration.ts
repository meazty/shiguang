import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { getBackupsDir, getDataDir, getUploadsDir } from "./db";
import { getAsyncDbAdapter } from "./db/client";
import {
  isLegacyIndexFile,
  readLegacyUploadIndex,
  writeLegacyUploadIndex,
} from "./legacy-uploads";

export type StorageSectionResult = {
  pending: number;
  migrated: number;
  deduplicated: number;
  conflicts: number;
  failed: number;
  bytes: number;
};

export type StorageMigrationReport = {
  executed: boolean;
  owner: { id: string; username: string } | null;
  ownerMissing: boolean;
  changed: boolean;
  uploads: StorageSectionResult;
  backups: StorageSectionResult;
  errors: Array<{ section: "uploads" | "backups"; name: string; message: string }>;
  conflicts: Array<{ section: "uploads" | "backups"; name: string; reason: string }>;
};

export function getLegacyBackupsDir(): string {
  return path.join(getDataDir(), "backups");
}

function emptySection(): StorageSectionResult {
  return { pending: 0, migrated: 0, deduplicated: 0, conflicts: 0, failed: 0, bytes: 0 };
}

async function listFiles(dir: string): Promise<string[]> {
  try {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && !entry.name.startsWith(".migrate-"))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

async function fileSize(file: string): Promise<number> {
  try {
    return (await fsp.stat(file)).size;
  } catch {
    return 0;
  }
}

function hashFile(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(file);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function sameFile(a: string, b: string): Promise<boolean> {
  try {
    const [statA, statB] = await Promise.all([fsp.stat(a), fsp.stat(b)]);
    if (!statA.isFile() || !statB.isFile() || statA.size !== statB.size) return false;
    const [hashA, hashB] = [await hashFile(a), await hashFile(b)];
    return hashA === hashB;
  } catch {
    return false;
  }
}

async function copyVerified(source: string, target: string): Promise<void> {
  const directory = path.dirname(target);
  await fsp.mkdir(directory, { recursive: true });
  const temp = path.join(
    directory,
    `.migrate-${process.pid}-${crypto.randomUUID()}-${path.basename(target)}`,
  );
  try {
    await fsp.copyFile(source, temp);
    if (!(await sameFile(source, temp))) throw new Error("复制校验失败");
    await fsp.rename(temp, target);
  } catch (error) {
    await fsp.rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function ownerAccount(): Promise<{
  id: string;
  username: string;
} | null> {
  try {
    const db = getAsyncDbAdapter();
    const row = await db.get<{ id?: string; username?: string }>(
      "SELECT id, username FROM accounts WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1",
    );
    return row?.id
      ? { id: String(row.id), username: String(row.username ?? "") }
      : null;
  } catch {
    return null;
  }
}

async function migrateUploads(
  section: StorageSectionResult,
  report: StorageMigrationReport,
  owner: { id: string; username: string } | null,
  apply: boolean,
): Promise<void> {
  const sourceDir = getUploadsDir();
  const names = (await listFiles(sourceDir)).filter(
    (name) => !isLegacyIndexFile(name),
  );
  section.pending = names.length;
  if (!apply || names.length === 0) return;
  if (!owner) {
    report.ownerMissing = true;
    return;
  }

  const targetDir = getUploadsDir(owner.id);
  const index = await readLegacyUploadIndex();
  let indexChanged = false;
  const moves: Array<{
    name: string;
    source: string;
    target: string;
    size: number;
    createdTarget: boolean;
  }> = [];

  for (const name of names) {
    const source = path.join(sourceDir, name);
    const target = path.join(targetDir, name);
    try {
      const size = await fileSize(source);
      if (await fsp.stat(target).then(() => true).catch(() => false)) {
        if (await sameFile(source, target)) {
          if (index[name] !== owner.id) {
            index[name] = owner.id;
            indexChanged = true;
          }
          moves.push({ name, source, target, size, createdTarget: false });
        } else {
          section.conflicts += 1;
          report.conflicts.push({
            section: "uploads",
            name,
            reason: "管理员目录已有同名文件且内容不同，已保留原文件",
          });
        }
        continue;
      }
      await copyVerified(source, target);
      index[name] = owner.id;
      indexChanged = true;
      moves.push({ name, source, target, size, createdTarget: true });
    } catch (error) {
      section.failed += 1;
      report.errors.push({
        section: "uploads",
        name,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (moves.length === 0) return;

  if (indexChanged) {
    try {
      await writeLegacyUploadIndex(index);
    } catch (error) {
      for (const move of moves) {
        if (move.createdTarget) {
          await fsp.rm(move.target, { force: true }).catch(() => undefined);
        }
      }
      section.failed += moves.length;
      report.errors.push({
        section: "uploads",
        name: "legacy-index.json",
        message: `写入索引失败，已回退复制：${
          error instanceof Error ? error.message : String(error)
        }`,
      });
      return;
    }
  }

  for (const move of moves) {
    try {
      await fsp.rm(move.source, { force: true });
      section.migrated += 1;
      section.bytes += move.size;
      if (!move.createdTarget) section.deduplicated += 1;
    } catch (error) {
      section.failed += 1;
      report.errors.push({
        section: "uploads",
        name: move.name,
        message: `删除旧文件失败：${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  }
}

async function conflictTarget(dir: string, name: string): Promise<string> {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const conflicts = path.join(dir, "legacy-conflicts");
  await fsp.mkdir(conflicts, { recursive: true });
  return path.join(conflicts, `${stamp}-${crypto.randomUUID().slice(0, 8)}-${name}`);
}

async function migrateBackups(
  section: StorageSectionResult,
  report: StorageMigrationReport,
  apply: boolean,
): Promise<void> {
  const sourceDir = getLegacyBackupsDir();
  const targetDir = getBackupsDir();
  const names = await listFiles(sourceDir);
  section.pending = names.length;
  if (!apply || names.length === 0) return;

  for (const name of names) {
    const source = path.join(sourceDir, name);
    const target = path.join(targetDir, name);
    try {
      const size = await fileSize(source);
      if (await fsp.stat(target).then(() => true).catch(() => false)) {
        if (await sameFile(source, target)) {
          await fsp.rm(source, { force: true });
          section.migrated += 1;
          section.deduplicated += 1;
          section.bytes += size;
          continue;
        }
        const [sourceStat, targetStat] = await Promise.all([
          fsp.stat(source),
          fsp.stat(target),
        ]);
        const preserved = await conflictTarget(targetDir, name);
        if (sourceStat.mtimeMs > targetStat.mtimeMs) {
          await fsp.rename(target, preserved);
          await copyVerified(source, target);
        } else {
          await copyVerified(source, preserved);
        }
        await fsp.rm(source, { force: true });
        section.migrated += 1;
        section.conflicts += 1;
        section.bytes += size;
        report.conflicts.push({
          section: "backups",
          name,
          reason:
            "同名备份已按修改时间保留较新副本，另一个移入 legacy-conflicts",
        });
        continue;
      }
      await copyVerified(source, target);
      await fsp.rm(source, { force: true });
      section.migrated += 1;
      section.bytes += size;
    } catch (error) {
      section.failed += 1;
      report.errors.push({
        section: "backups",
        name,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

async function collect(apply: boolean): Promise<StorageMigrationReport> {
  const owner = await ownerAccount();
  const report: StorageMigrationReport = {
    executed: apply,
    owner,
    ownerMissing: false,
    changed: false,
    uploads: emptySection(),
    backups: emptySection(),
    errors: [],
    conflicts: [],
  };
  await migrateUploads(report.uploads, report, owner, apply);
  await migrateBackups(report.backups, report, apply);
  report.changed =
    report.uploads.migrated + report.backups.migrated > 0;
  return report;
}

export function scanLegacyStorage(): Promise<StorageMigrationReport> {
  return collect(false);
}

export function migrateLegacyStorage(): Promise<StorageMigrationReport> {
  return collect(true);
}
