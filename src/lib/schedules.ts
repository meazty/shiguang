import { getAsyncDbAdapter } from "@/lib/db/client";
import { asyncHasFeature } from "@/lib/entitlement";
import { databaseProvider } from "@/lib/database-config";
import { createBackup } from "@/lib/db";
import {
  resolveRemoteStoreAsync,
  uploadLatestBackupAsync,
} from "@/lib/backup-remote";
import { readStorageConfigAsync, s3Ready } from "@/lib/s3";
import { runSync } from "@/lib/sync";

export const SYNC_INTERVAL_OPTIONS = [15, 30, 60, 180, 360, 720, 1440];

export type BackupSchedule = {
  enabled: boolean;
  time: string;
};

export type SyncSchedule = {
  enabled: boolean;
  intervalMinutes: number;
};

export type ScheduleStatus = {
  backupLastDate: string | null;
  backupLastRunAt: string | null;
  backupLastOk: boolean | null;
  backupLastError: string | null;
  syncLastRunAt: string | null;
  syncLastOk: boolean | null;
  syncLastError: string | null;
};

export type ScheduleView = {
  backup: BackupSchedule;
  sync: SyncSchedule;
  status: ScheduleStatus;
};

const BACKUP_KEY = "schedule_backup";
const SYNC_KEY = "schedule_sync";
const STATUS_KEY = "schedule_status";

const DEFAULT_BACKUP: BackupSchedule = { enabled: false, time: "03:00" };
const DEFAULT_SYNC: SyncSchedule = { enabled: false, intervalMinutes: 30 };
const DEFAULT_STATUS: ScheduleStatus = {
  backupLastDate: null,
  backupLastRunAt: null,
  backupLastOk: null,
  backupLastError: null,
  syncLastRunAt: null,
  syncLastOk: null,
  syncLastError: null,
};

function normalizeTime(value: unknown): string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    ? value
    : DEFAULT_BACKUP.time;
}

function normalizeInterval(value: unknown): number {
  const minutes = Math.round(Number(value));
  return SYNC_INTERVAL_OPTIONS.includes(minutes)
    ? minutes
    : DEFAULT_SYNC.intervalMinutes;
}

function normalizeBackup(value: unknown): BackupSchedule {
  const input = (value ?? {}) as Partial<BackupSchedule>;
  return {
    enabled: input.enabled === true,
    time: normalizeTime(input.time),
  };
}

function normalizeSync(value: unknown): SyncSchedule {
  const input = (value ?? {}) as Partial<SyncSchedule>;
  return {
    enabled: input.enabled === true,
    intervalMinutes: normalizeInterval(input.intervalMinutes),
  };
}

function normalizeStatus(value: unknown): ScheduleStatus {
  const input = (value ?? {}) as Partial<ScheduleStatus>;
  return {
    backupLastDate:
      typeof input.backupLastDate === "string" ? input.backupLastDate : null,
    backupLastRunAt:
      typeof input.backupLastRunAt === "string" ? input.backupLastRunAt : null,
    backupLastOk:
      typeof input.backupLastOk === "boolean" ? input.backupLastOk : null,
    backupLastError:
      typeof input.backupLastError === "string" ? input.backupLastError : null,
    syncLastRunAt:
      typeof input.syncLastRunAt === "string" ? input.syncLastRunAt : null,
    syncLastOk: typeof input.syncLastOk === "boolean" ? input.syncLastOk : null,
    syncLastError:
      typeof input.syncLastError === "string" ? input.syncLastError : null,
  };
}

async function readMeta(key: string): Promise<unknown> {
  try {
    const row = await getAsyncDbAdapter().get<{ value?: string }>(
      "SELECT value FROM meta WHERE key = ?",
      [key],
    );
    return row?.value ? JSON.parse(row.value) : null;
  } catch {
    return null;
  }
}

async function writeMeta(key: string, value: unknown): Promise<void> {
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    [key, JSON.stringify(value)],
  );
}

export async function readSchedulesAsync(): Promise<ScheduleView> {
  const [backup, sync, status] = await Promise.all([
    readMeta(BACKUP_KEY),
    readMeta(SYNC_KEY),
    readMeta(STATUS_KEY),
  ]);
  return {
    backup: normalizeBackup(backup),
    sync: normalizeSync(sync),
    status: normalizeStatus(status),
  };
}

export async function saveSchedulesAsync(patch: {
  backup?: Partial<BackupSchedule>;
  sync?: Partial<SyncSchedule>;
}): Promise<ScheduleView> {
  const current = await readSchedulesAsync();
  if (patch.backup) {
    await writeMeta(
      BACKUP_KEY,
      normalizeBackup({ ...current.backup, ...patch.backup }),
    );
  }
  if (patch.sync) {
    await writeMeta(
      SYNC_KEY,
      normalizeSync({ ...current.sync, ...patch.sync }),
    );
  }
  return readSchedulesAsync();
}

function localDateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function saveStatus(status: ScheduleStatus): Promise<void> {
  await writeMeta(STATUS_KEY, status);
}

async function runScheduledBackupAsync(now: Date): Promise<void> {
  const view = await readSchedulesAsync();
  if (!view.backup.enabled) return;
  const dateKey = localDateKey(now);
  if (view.status.backupLastDate === dateKey) return;
  const [hours, minutes] = view.backup.time.split(":").map(Number);
  if (now.getHours() * 60 + now.getMinutes() < hours * 60 + minutes) return;

  const status: ScheduleStatus = {
    ...view.status,
    backupLastDate: dateKey,
    backupLastRunAt: now.toISOString(),
  };
  try {
    if (databaseProvider() === "postgres") {
      throw new Error("PostgreSQL 模式请使用 JSON 导出备份");
    }
    if (!createBackup(true)) {
      throw new Error("本地快照创建失败");
    }
    const remote = await resolveRemoteStoreAsync();
    if (remote && (await asyncHasFeature("remote_backup"))) {
      await uploadLatestBackupAsync(remote);
    }
    status.backupLastOk = true;
    status.backupLastError = null;
  } catch (error) {
    status.backupLastOk = false;
    status.backupLastError = (error as Error).message;
    console.error("[schedule] backup failed:", status.backupLastError);
  }
  await saveStatus(status);
}

async function runScheduledSyncAsync(now: Date): Promise<void> {
  const view = await readSchedulesAsync();
  if (!view.sync.enabled) return;
  const lastRun = view.status.syncLastRunAt
    ? Date.parse(view.status.syncLastRunAt)
    : 0;
  if (
    Number.isFinite(lastRun) &&
    lastRun > 0 &&
    now.getTime() - lastRun < view.sync.intervalMinutes * 60_000
  ) {
    return;
  }
  const storage = await readStorageConfigAsync();
  if (!s3Ready(storage)) return;
  if (!(await asyncHasFeature("sync"))) return;

  const status: ScheduleStatus = {
    ...view.status,
    syncLastRunAt: now.toISOString(),
  };
  try {
    const report = await runSync();
    const ok = report.ok && report.errors.length === 0;
    status.syncLastOk = ok;
    status.syncLastError = ok
      ? null
      : (report.errors[0] ?? "同步完成，但有错误");
  } catch (error) {
    const message = (error as Error).message;
    if (message.includes("正在进行")) return;
    status.syncLastOk = false;
    status.syncLastError = message;
    console.error("[schedule] sync failed:", message);
  }
  await saveStatus(status);
}

export async function runScheduledTasksAsync(now = new Date()): Promise<void> {
  const globalScheduler = globalThis as typeof globalThis & {
    __shiguangSchedulerRunning?: boolean;
  };
  if (globalScheduler.__shiguangSchedulerRunning) return;
  globalScheduler.__shiguangSchedulerRunning = true;
  try {
    await runScheduledBackupAsync(now);
    await runScheduledSyncAsync(now);
  } finally {
    globalScheduler.__shiguangSchedulerRunning = false;
  }
}
