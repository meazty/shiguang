import fs from "node:fs/promises";
import path from "node:path";
import { getDataDir, getUploadsDir } from "./db";

export const LEGACY_INDEX_FILE = "legacy-uploads.json";
const OLD_INDEX_FILE = "legacy-index.json";

type LegacyIndex = {
  version?: number;
  updatedAt?: string;
  uploads?: Record<string, string>;
};

/** 索引放在数据目录根，不能落在可被 /api/files 读取的 uploads/ 里。 */
export function legacyIndexPath(): string {
  return path.join(getDataDir(), LEGACY_INDEX_FILE);
}

function oldIndexPath(): string {
  return path.join(getUploadsDir(), OLD_INDEX_FILE);
}

export function isLegacyIndexFile(name: string): boolean {
  return (
    name === LEGACY_INDEX_FILE ||
    name === OLD_INDEX_FILE ||
    name.startsWith(".migrate-")
  );
}

function parseIndex(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw) as LegacyIndex;
    if (!parsed || typeof parsed !== "object" || !parsed.uploads) return {};
    const entries: Record<string, string> = {};
    for (const [name, accountId] of Object.entries(parsed.uploads)) {
      if (
        typeof name === "string" &&
        name &&
        !name.includes("..") &&
        !name.includes("/") &&
        !name.includes("\\") &&
        typeof accountId === "string" &&
        /^[a-z0-9-]+$/i.test(accountId)
      ) {
        entries[name] = accountId;
      }
    }
    return entries;
  } catch {
    return {};
  }
}

export async function readLegacyUploadIndex(): Promise<Record<string, string>> {
  const entries: Record<string, string> = {};
  try {
    Object.assign(entries, parseIndex(await fs.readFile(oldIndexPath(), "utf8")));
  } catch {
    /* 旧版索引不存在 */
  }
  try {
    Object.assign(entries, parseIndex(await fs.readFile(legacyIndexPath(), "utf8")));
  } catch {
    /* 尚未迁移 */
  }
  return entries;
}

export async function writeLegacyUploadIndex(
  uploads: Record<string, string>,
): Promise<void> {
  const target = legacyIndexPath();
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.tmp-${process.pid}`;
  const body: LegacyIndex = {
    version: 1,
    updatedAt: new Date().toISOString(),
    uploads,
  };
  await fs.writeFile(temp, JSON.stringify(body, null, 2));
  await fs.rename(temp, target);
}

/** 旧附件没有 account 参数，迁移后用索引把文件名指回管理员目录。 */
export async function legacyUploadOwner(
  name: string,
): Promise<string | null> {
  const index = await readLegacyUploadIndex();
  return index[name] ?? null;
}
