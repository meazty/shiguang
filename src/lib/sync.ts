import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getUploadsDir, nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { legacyUploadOwner } from "@/lib/legacy-uploads";
import {
  asyncArchivePage,
  asyncCreatePage,
  asyncGetDoc,
  asyncGetPage,
  asyncListPages,
  asyncUpdatePage,
} from "@/lib/pages-async";
import { asyncSaveDoc } from "@/lib/pages-async-save";
import {
  getObject,
  listObjects,
  putObject,
  readStorageConfigAsync,
  s3Ready,
} from "@/lib/s3";
import type { Page as PageType } from "@/lib/types";

export type SyncReport = {
  ok: boolean;
  deviceId: string;
  pushed: number;
  pulled: number;
  conflicts: number;
  conflictPages: Array<{ id: string; title: string }>;
  attachments: number;
  attachmentFiles: Array<{
    name: string;
    size: number;
    url: string;
    status: "uploaded" | "failed";
  }>;
  skipped: number;
  deleted: number;
  errors: string[];
  canceled: boolean;
  finishedAt: string;
};

export type SyncProgress = {
  running: boolean;
  cancelRequested: boolean;
  phase: "idle" | "pages" | "attachments";
  currentPage: number;
  totalPages: number;
  currentFile: string | null;
  currentFileBytes: number;
  completedFiles: number;
  totalFiles: number;
  uploadedBytes: number;
  startedAt: string | null;
  finishedAt: string | null;
  canceled: boolean;
};

type SyncState = {
  pageId: string;
  remoteRev: string | null;
  remoteHash: string | null;
  syncedHash: string | null;
};

type RemotePage = {
  version?: number;
  id?: string;
  rev?: string;
  deviceId?: string;
  updatedAt?: string;
  hash?: string;
  page?: PageType;
  doc?: string | null;
};

const PAGE_PREFIX = "sync/v1/pages/";
const TOMB_PREFIX = "sync/v1/tombstones/";

const globalSync = globalThis as unknown as {
  __shiguangSync?: {
    running: boolean;
    cancelRequested: boolean;
    controller?: AbortController;
    progress: SyncProgress;
  };
};

function syncControl() {
  if (!globalSync.__shiguangSync) {
    globalSync.__shiguangSync = {
      running: false,
      cancelRequested: false,
      progress: {
        running: false,
        cancelRequested: false,
        phase: "idle",
        currentPage: 0,
        totalPages: 0,
        currentFile: null,
        currentFileBytes: 0,
        completedFiles: 0,
        totalFiles: 0,
        uploadedBytes: 0,
        startedAt: null,
        finishedAt: null,
        canceled: false,
      },
    };
  }
  return globalSync.__shiguangSync;
}

export function readSyncProgress(): SyncProgress {
  const control = syncControl();
  return {
    ...control.progress,
    running: control.running,
    cancelRequested: control.cancelRequested,
  };
}

export function requestSyncCancel(): boolean {
  const control = syncControl();
  if (!control.running) return false;
  control.cancelRequested = true;
  control.progress.cancelRequested = true;
  control.controller?.abort();
  return true;
}

async function deviceId(): Promise<string> {
  const db = getAsyncDbAdapter();
  const row = await db.get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = 'sync_device_id'",
  );
  if (row?.value) return row.value;
  const id = crypto.randomUUID();
  await db.run(
    "INSERT INTO meta (key, value) VALUES ('sync_device_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [id],
  );
  return id;
}

async function stateMap(): Promise<Map<string, SyncState>> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM sync_state",
  );
  return new Map(
    rows.map((row) => [
      String(row.page_id),
      {
        pageId: String(row.page_id),
        remoteRev: row.remote_rev ? String(row.remote_rev) : null,
        remoteHash: row.remote_hash ? String(row.remote_hash) : null,
        syncedHash: row.synced_hash ? String(row.synced_hash) : null,
      },
    ]),
  );
}

function pageContent(page: PageType, doc: string | null): string {
  return JSON.stringify({
    title: page.title,
    icon: page.icon,
    cover: page.cover,
    coverY: page.coverY,
    parentId: page.parentId,
    pinned: page.pinned,
    tags: page.tags,
    archivedAt: page.archivedAt,
    doc: doc ?? "",
  });
}

function hashPage(page: PageType, doc: string | null): string {
  return crypto.createHash("sha256").update(pageContent(page, doc)).digest("hex");
}

function serializePage(page: PageType): PageType {
  return {
    id: page.id,
    workspaceId: page.workspaceId,
    parentId: page.parentId,
    title: page.title,
    icon: page.icon,
    cover: page.cover,
    coverY: page.coverY,
    position: page.position,
    pinned: page.pinned,
    tags: page.tags,
    locked: page.locked,
    lockHint: page.lockHint,
    createdAt: page.createdAt,
    updatedAt: page.updatedAt,
    archivedAt: page.archivedAt,
  };
}

/** 远端 workspace 在本实例不存在时，落到本实例的第一个工作空间。 */
async function localWorkspaceId(requested?: string | null): Promise<string | null> {
  const db = getAsyncDbAdapter();
  if (requested) {
    const found = await db.get("SELECT id FROM workspaces WHERE id = ?", [
      requested,
    ]);
    if (found) return requested;
  }
  const row = await db.get<{ id?: string }>(
    "SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1",
  );
  return row?.id ?? null;
}

async function applyRemotePage(remote: RemotePage): Promise<void> {
  if (!remote.id || !remote.page) throw new Error("远端页面缺少 id");
  const page = remote.page;
  const db = getAsyncDbAdapter();
  const parentId =
    page.parentId && (await asyncGetPage(page.parentId)) ? page.parentId : null;
  if (await asyncGetPage(page.id)) {
    await db.run(
      `UPDATE pages SET parent_id = ?, title = ?, icon = ?, cover = ?, cover_y = ?,
         pinned = ?, tags = ?, updated_at = ? WHERE id = ?`,
      [
        parentId,
        page.title,
        page.icon,
        page.cover,
        page.coverY,
        page.pinned,
        JSON.stringify(page.tags ?? []),
        page.updatedAt ?? nowIso(),
        page.id,
      ],
    );
  } else {
    await db.run(
      `INSERT INTO pages (id, parent_id, title, icon, cover, cover_y, position, pinned, tags, created_at, updated_at, workspace_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        page.id,
        parentId,
        page.title,
        page.icon,
        page.cover,
        page.coverY,
        page.position ?? String(Date.now()),
        page.pinned,
        JSON.stringify(page.tags ?? []),
        page.createdAt ?? nowIso(),
        page.updatedAt ?? nowIso(),
        await localWorkspaceId(page.workspaceId),
      ],
    );
  }
  await asyncSaveDoc(page.id, remote.doc ?? "[]", { force: true });
}

async function saveState(
  pageId: string,
  rev: string,
  remoteHash: string,
  syncedHash: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    `INSERT INTO sync_state (page_id, remote_rev, remote_hash, synced_hash, synced_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(page_id) DO UPDATE SET remote_rev = excluded.remote_rev,
       remote_hash = excluded.remote_hash, synced_hash = excluded.synced_hash,
       synced_at = excluded.synced_at`,
    [pageId, rev, remoteHash, syncedHash, nowIso()],
  );
}

async function clearState(pageId: string): Promise<void> {
  await getAsyncDbAdapter().run("DELETE FROM sync_state WHERE page_id = ?", [
    pageId,
  ]);
}

async function pushPage(
  page: PageType,
  doc: string | null,
  hash: string,
  currentDeviceId: string,
): Promise<void> {
  const rev = crypto.randomUUID();
  const payload = {
    version: 1,
    id: page.id,
    rev,
    deviceId: currentDeviceId,
    updatedAt: nowIso(),
    hash,
    page: serializePage(page),
    doc,
  };
  await putObject(
    `${PAGE_PREFIX}${page.id}.json`,
    Buffer.from(JSON.stringify(payload)),
    "application/json",
  );
  await saveState(page.id, rev, hash, hash);
}

async function readRemotePages(): Promise<Map<string, RemotePage>> {
  const entries = await listObjects(PAGE_PREFIX, 1000);
  const map = new Map<string, RemotePage>();
  for (const entry of entries) {
    if (!entry.key.endsWith(".json")) continue;
    const object = await getObject(entry.key);
    if (!object) continue;
    try {
      const parsed = JSON.parse(object.body.toString("utf8")) as RemotePage;
      if (parsed.id) map.set(parsed.id, parsed);
    } catch {
      /* skip malformed remote page */
    }
  }
  return map;
}

async function readRemoteTombstones(): Promise<Set<string>> {
  const entries = await listObjects(TOMB_PREFIX, 500);
  const set = new Set<string>();
  for (const entry of entries) {
    const name = entry.key.slice(TOMB_PREFIX.length).replace(/\.json$/, "");
    if (name) set.add(name);
  }
  return set;
}

async function uploadLocalTombstones(): Promise<number> {
  const db = getAsyncDbAdapter();
  const rows = await db.all<{ page_id: string; deleted_at: unknown }>(
    "SELECT page_id, deleted_at FROM sync_tombstones WHERE pushed_at IS NULL",
  );
  for (const row of rows) {
    await putObject(
      `${TOMB_PREFIX}${row.page_id}.json`,
      Buffer.from(
        JSON.stringify({
          version: 1,
          id: row.page_id,
          deletedAt: new Date(String(row.deleted_at)).toISOString(),
        }),
      ),
      "application/json",
    );
    await db.run("UPDATE sync_tombstones SET pushed_at = ? WHERE page_id = ?", [
      nowIso(),
      row.page_id,
    ]);
  }
  return rows.length;
}

function conflictTitle(title: string): string {
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  return `${title.trim() || "未命名"}（冲突副本 ${stamp}）`;
}

type LocalAsset = { name: string; accountId: string | null };

/** 本地上传可能是根目录旧文件，也可能是 accounts/<id>/ 下的账号文件。 */
function localAsset(url: string): LocalAsset | null {
  try {
    const parsed = new URL(url, "http://placeholder");
    if (!parsed.pathname.startsWith("/api/files/")) return null;
    const rest = parsed.pathname.slice("/api/files/".length);
    if (!rest || rest.includes("/")) return null;
    const name = decodeURIComponent(rest);
    if (!name || name.includes("..") || name.includes("\\")) return null;
    const account = parsed.searchParams.get("account");
    const accountId =
      account && /^[a-z0-9-]+$/i.test(account) ? account : null;
    return { name, accountId };
  } catch {
    return null;
  }
}

function mimeForAsset(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
    pdf: "application/pdf",
    mp4: "video/mp4",
    webm: "video/webm",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    txt: "text/plain",
    md: "text/markdown",
    zip: "application/zip",
    json: "application/json",
  };
  return map[extension] ?? "application/octet-stream";
}

async function uploadLocalAsset(
  url: string,
  cache: Map<string, string>,
  report: SyncReport,
): Promise<string | null> {
  const cached = cache.get(url);
  if (cached) return cached;
  const asset = localAsset(url);
  if (!asset) return null;
  const { name } = asset;
  const control = syncControl();
  if (control.cancelRequested) return null;
  const controller = new AbortController();
  control.controller = controller;
  try {
    const legacyOwner = asset.accountId
      ? null
      : await legacyUploadOwner(name);
    const directories = [
      asset.accountId ? getUploadsDir(asset.accountId) : null,
      legacyOwner ? getUploadsDir(legacyOwner) : null,
      getUploadsDir(),
    ].filter((directory): directory is string => Boolean(directory));
    let buffer: Buffer | null = null;
    for (const directory of directories) {
      try {
        buffer = await fs.promises.readFile(
          path.join(/* turbopackIgnore: true */ directory, name),
        );
        break;
      } catch {
        /* try the next directory */
      }
    }
    if (!buffer) throw new Error(`找不到附件 ${name}`);
    if (control.cancelRequested) return null;
    control.progress.phase = "attachments";
    control.progress.totalFiles += 1;
    control.progress.currentFile = name;
    control.progress.currentFileBytes = buffer.length;
    const extension = name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const hash = crypto.createHash("sha256").update(buffer).digest("hex");
    const key = `sync/v1/files/${hash}.${extension}`;
    const uploaded = await putObject(
      key,
      buffer,
      mimeForAsset(name),
      controller.signal,
    );
    cache.set(url, uploaded.url);
    report.attachments += 1;
    report.attachmentFiles.push({
      name,
      size: buffer.length,
      url: uploaded.url,
      status: "uploaded",
    });
    control.progress.completedFiles += 1;
    control.progress.uploadedBytes += buffer.length;
    control.progress.currentFile = null;
    control.progress.currentFileBytes = 0;
    return uploaded.url;
  } catch (error) {
    if (controller.signal.aborted || control.cancelRequested) {
      control.progress.currentFile = null;
      control.progress.currentFileBytes = 0;
      return null;
    }
    report.ok = false;
    report.attachmentFiles.push({
      name,
      size: 0,
      url,
      status: "failed",
    });
    report.errors.push(`附件 ${name}: ${(error as Error).message}`);
    control.progress.completedFiles += 1;
    control.progress.currentFile = null;
    control.progress.currentFileBytes = 0;
    return null;
  } finally {
    if (control.controller === controller) control.controller = undefined;
  }
}

async function rewriteLocalAssets(
  value: unknown,
  cache: Map<string, string>,
  report: SyncReport,
): Promise<{ value: unknown; changed: boolean }> {
  if (typeof value === "string") {
    const remote = await uploadLocalAsset(value, cache, report);
    return remote && remote !== value
      ? { value: remote, changed: true }
      : { value, changed: false };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = [];
    for (const item of value) {
      const rewritten = await rewriteLocalAssets(item, cache, report);
      next.push(rewritten.value);
      changed = changed || rewritten.changed;
    }
    return { value: next, changed };
  }
  if (!value || typeof value !== "object") return { value, changed: false };
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (
      (key === "url" || key === "src") &&
      typeof child === "string" &&
      localAsset(child)
    ) {
      const remote = await uploadLocalAsset(child, cache, report);
      next[key] = remote ?? child;
      changed = changed || Boolean(remote && remote !== child);
      continue;
    }
    const rewritten = await rewriteLocalAssets(child, cache, report);
    next[key] = rewritten.value;
    changed = changed || rewritten.changed;
  }
  return { value: next, changed };
}

export async function runSync(): Promise<SyncReport> {
  const config = await readStorageConfigAsync();
  if (!s3Ready(config)) throw new Error("尚未配置 S3 文件存储");
  const control = syncControl();
  if (control.running) throw new Error("同步正在进行中");
  control.running = true;
  control.cancelRequested = false;
  control.controller = undefined;
  control.progress = {
    running: true,
    cancelRequested: false,
    phase: "pages",
    currentPage: 0,
    totalPages: 0,
    currentFile: null,
    currentFileBytes: 0,
    completedFiles: 0,
    totalFiles: 0,
    uploadedBytes: 0,
    startedAt: nowIso(),
    finishedAt: null,
    canceled: false,
  };
  const currentDeviceId = await deviceId();
  const report: SyncReport = {
    ok: true,
    deviceId: currentDeviceId,
    pushed: 0,
    pulled: 0,
    conflicts: 0,
    conflictPages: [],
    attachments: 0,
    attachmentFiles: [],
    skipped: 0,
    deleted: 0,
    errors: [],
    canceled: false,
    finishedAt: nowIso(),
  };

  try {
    const remotePages = await readRemotePages();
    const remoteTombs = await readRemoteTombstones();
    const localPages = await asyncListPages();
    const localById = new Map(localPages.map((page) => [page.id, page]));
    const states = await stateMap();
    const assetCache = new Map<string, string>();

    for (const pageId of remoteTombs) {
      const local = localById.get(pageId);
      if (!local) continue;
      if (local.locked) {
        report.skipped += 1;
        continue;
      }
      await asyncArchivePage(pageId, true);
      await clearState(pageId);
      report.deleted += 1;
    }

    for (const localPage of localPages) {
      if (control.cancelRequested) {
        report.canceled = true;
        break;
      }
      control.progress.currentPage += 1;
      control.progress.totalPages = localPages.length;
      let page = localPage;
      if (page.locked) {
        report.skipped += 1;
        continue;
      }
      try {
        let doc = await asyncGetDoc(page.id);
        if (doc) {
          try {
            const before = JSON.parse(doc) as unknown;
            const rewritten = await rewriteLocalAssets(
              before,
              assetCache,
              report,
            );
            if (rewritten.changed) {
              doc = JSON.stringify(rewritten.value);
              await asyncSaveDoc(page.id, doc, { force: true });
              page = (await asyncGetPage(page.id)) ?? page;
            }
          } catch {
            /* a malformed doc is still synced as-is */
          }
        }
        if (page.cover && localAsset(page.cover)) {
          const remoteCover = await uploadLocalAsset(
            page.cover,
            assetCache,
            report,
          );
          if (remoteCover) {
            page = (await asyncUpdatePage(page.id, { cover: remoteCover })) ?? page;
          }
        }
        if (control.cancelRequested) {
          report.canceled = true;
          break;
        }
        const hash = hashPage(page, doc);
        const state = states.get(page.id);
        const remote = remotePages.get(page.id);
        const localChanged = !state || state.syncedHash !== hash;
        const remoteChanged =
          Boolean(remote) &&
          (!state || state.remoteHash !== remote!.hash);

        if (!remote) {
          if (localChanged) {
            await pushPage(page, doc, hash, currentDeviceId);
            report.pushed += 1;
          }
          continue;
        }

        if (localChanged && remoteChanged && hash !== remote.hash) {
          const copy = await asyncCreatePage({
            title: conflictTitle(page.title),
            parentId: page.parentId,
            icon: page.icon,
            workspaceId: page.workspaceId,
          });
          await asyncSaveDoc(copy.id, doc ?? "[]", { force: true });
          const copyPage = (await asyncGetPage(copy.id))!;
          const copyHash = hashPage(copyPage, doc);
          await pushPage(copyPage, doc, copyHash, currentDeviceId);
          report.conflicts += 1;
          report.conflictPages.push({
            id: copy.id,
            title: copyPage.title,
          });
          report.pushed += 1;
          await applyRemotePage(remote);
          await saveState(
            page.id,
            remote.rev ?? "",
            remote.hash ?? "",
            remote.hash ?? "",
          );
          report.pulled += 1;
          continue;
        }

        if (!localChanged && remoteChanged) {
          await applyRemotePage(remote);
          await saveState(
            page.id,
            remote.rev ?? "",
            remote.hash ?? "",
            remote.hash ?? "",
          );
          report.pulled += 1;
          continue;
        }

        if (localChanged) {
          await pushPage(page, doc, hash, currentDeviceId);
          report.pushed += 1;
        } else if (state && remote.hash && state.remoteHash !== remote.hash) {
          await saveState(page.id, remote.rev ?? "", remote.hash, hash);
        }
      } catch (error) {
        report.ok = false;
        report.errors.push(`${page.title || page.id}: ${(error as Error).message}`);
      }
    }

    for (const remote of remotePages.values()) {
      if (!remote.id || !remote.page || localById.has(remote.id)) continue;
      if (remote.page.locked || remoteTombs.has(remote.id)) {
        report.skipped += 1;
        continue;
      }
      try {
        await applyRemotePage(remote);
        await saveState(remote.id, remote.rev ?? "", remote.hash ?? "", remote.hash ?? "");
        report.pulled += 1;
      } catch (error) {
        report.ok = false;
        report.errors.push(`${remote.id}: ${(error as Error).message}`);
      }
    }

    report.deleted += await uploadLocalTombstones();
    report.finishedAt = nowIso();
    await getAsyncDbAdapter().run(
      "INSERT INTO meta (key, value) VALUES ('sync_last_report', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [JSON.stringify(report)],
    );
    return report;
  } finally {
    control.running = false;
    control.controller = undefined;
    control.progress.running = false;
    control.progress.finishedAt = nowIso();
    control.progress.canceled = report.canceled;
    control.progress.currentFile = null;
    control.progress.phase = "idle";
  }
}

export async function syncStatus(): Promise<{
  configured: boolean;
  deviceId: string;
  last: SyncReport | null;
}> {
  const config = await readStorageConfigAsync();
  const row = await getAsyncDbAdapter().get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = 'sync_last_report'",
  );
  let last: SyncReport | null = null;
  if (row?.value) {
    try {
      last = JSON.parse(row.value) as SyncReport;
    } catch {
      last = null;
    }
  }
  return {
    configured: s3Ready(config),
    deviceId: await deviceId(),
    last,
  };
}
