import fs from "node:fs";
import path from "node:path";
import {
  createBackup,
  getBackupsDir,
  listBackups,
  nowIso,
  readBackupRetentionAsync,
} from "@/lib/db";
import {
  deleteObject,
  getObject,
  listObjects,
  putObject,
  readStorageConfigAsync,
  s3Ready,
} from "@/lib/s3";
import {
  deleteWebdavObject,
  getWebdavObject,
  listWebdavObjects,
  putWebdavObject,
  readWebdavConfigAsync,
  webdavReady,
} from "@/lib/webdav";

export type RemoteProvider = "s3" | "webdav";

export type RemoteObject = {
  key: string;
  size: number;
  updatedAt: string;
};

export type RemoteStore = {
  provider: RemoteProvider;
  list(prefix: string, limit?: number): Promise<RemoteObject[]>;
  get(key: string): Promise<{ body: Buffer; contentType: string } | null>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export async function resolveRemoteStoreAsync(): Promise<RemoteStore | null> {
  const storage = await readStorageConfigAsync();
  if (s3Ready(storage)) {
    return {
      provider: "s3",
      list: (prefix, limit) => listObjects(prefix, limit),
      get: (key) => getObject(key),
      put: (key, body, contentType) => putObject(key, body, contentType).then(() => undefined),
      remove: (key) => deleteObject(key),
    };
  }
  const webdav = await readWebdavConfigAsync();
  if (webdavReady(webdav)) {
    return {
      provider: "webdav",
      list: (prefix, limit) => listWebdavObjects(webdav, prefix, limit),
      get: (key) => getWebdavObject(webdav, key),
      put: (key, body, contentType) => putWebdavObject(webdav, key, body, contentType),
      remove: (key) => deleteWebdavObject(webdav, key),
    };
  }
  return null;
}

export const REMOTE_BACKUP_NAME = /^backups\/shiguang-\d{4}-\d{2}-\d{2}\.db$/;

export async function uploadLatestBackupAsync(store: RemoteStore): Promise<{
  ok: true;
  key: string;
  provider: RemoteProvider;
  size: number;
  pruned: number;
  uploadedAt: string;
}> {
  if (!createBackup(true)) {
    throw new Error("本地快照创建失败");
  }
  const latest = listBackups()[0];
  if (!latest) {
    throw new Error("没有可上传的备份");
  }
  const data = await fs.promises.readFile(
    path.join(getBackupsDir(), latest.name),
  );
  const key = `backups/${latest.name}`;
  await store.put(key, data, "application/x-sqlite3");
  const keep = (await readBackupRetentionAsync()).remote;
  const old = (await store.list("backups/", 100))
    .filter((item) => REMOTE_BACKUP_NAME.test(item.key))
    .sort((a, b) => (a.key < b.key ? 1 : -1))
    .slice(keep);
  for (const item of old) {
    try {
      await store.remove(item.key);
    } catch {
      /* pruning is best-effort */
    }
  }
  return {
    ok: true,
    key,
    provider: store.provider,
    size: data.length,
    pruned: old.length,
    uploadedAt: nowIso(),
  };
}
