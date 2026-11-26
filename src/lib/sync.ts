import crypto from "node:crypto";
import { getDb, newId, nowIso } from "@/lib/db";
import {
  archivePage,
  createPage,
  getDoc,
  getPage,
  listPages,
  saveDoc,
} from "@/lib/pages";
import {
  getObject,
  listObjects,
  putObject,
  readStorageConfig,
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
  skipped: number;
  deleted: number;
  errors: string[];
  finishedAt: string;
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
let running = false;

function deviceId(): string {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM meta WHERE key = 'sync_device_id'")
    .get() as { value?: string } | undefined;
  if (row?.value) return row.value;
  const id = crypto.randomUUID();
  db.prepare(
    "INSERT INTO meta (key, value) VALUES ('sync_device_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(id);
  return id;
}

function stateMap(): Map<string, SyncState> {
  const rows = getDb()
    .prepare("SELECT * FROM sync_state")
    .all() as Array<Record<string, unknown>>;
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

function applyRemotePage(remote: RemotePage): void {
  if (!remote.id || !remote.page) throw new Error("远端页面缺少 id");
  const page = remote.page;
  const db = getDb();
  const parentId =
    page.parentId && getPage(page.parentId) ? page.parentId : null;
  if (getPage(page.id)) {
    db.prepare(
      `UPDATE pages SET parent_id = ?, title = ?, icon = ?, cover = ?, cover_y = ?,
         pinned = ?, tags = ?, updated_at = ? WHERE id = ?`,
    ).run(
      parentId,
      page.title,
      page.icon,
      page.cover,
      page.coverY,
      page.pinned ? 1 : 0,
      JSON.stringify(page.tags ?? []),
      page.updatedAt ?? nowIso(),
      page.id,
    );
  } else {
    db.prepare(
      `INSERT INTO pages (id, parent_id, title, icon, cover, cover_y, position, pinned, tags, created_at, updated_at, workspace_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      page.id,
      parentId,
      page.title,
      page.icon,
      page.cover,
      page.coverY,
      page.position ?? String(Date.now()),
      page.pinned ? 1 : 0,
      JSON.stringify(page.tags ?? []),
      page.createdAt ?? nowIso(),
      page.updatedAt ?? nowIso(),
      page.workspaceId ?? null,
    );
  }
  saveDoc(page.id, remote.doc ?? "[]");
}

function saveState(
  pageId: string,
  rev: string,
  remoteHash: string,
  syncedHash: string,
): void {
  getDb()
    .prepare(
      `INSERT INTO sync_state (page_id, remote_rev, remote_hash, synced_hash, synced_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(page_id) DO UPDATE SET remote_rev = excluded.remote_rev,
         remote_hash = excluded.remote_hash, synced_hash = excluded.synced_hash,
         synced_at = excluded.synced_at`,
    )
    .run(pageId, rev, remoteHash, syncedHash, nowIso());
}

function clearState(pageId: string): void {
  getDb().prepare("DELETE FROM sync_state WHERE page_id = ?").run(pageId);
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
  saveState(page.id, rev, hash, hash);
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
  const rows = getDb()
    .prepare(
      "SELECT page_id, deleted_at FROM sync_tombstones WHERE pushed_at IS NULL",
    )
    .all() as Array<{ page_id: string; deleted_at: string }>;
  for (const row of rows) {
    await putObject(
      `${TOMB_PREFIX}${row.page_id}.json`,
      Buffer.from(
        JSON.stringify({
          version: 1,
          id: row.page_id,
          deletedAt: row.deleted_at,
        }),
      ),
      "application/json",
    );
    getDb()
      .prepare("UPDATE sync_tombstones SET pushed_at = ? WHERE page_id = ?")
      .run(nowIso(), row.page_id);
  }
  return rows.length;
}

function conflictTitle(title: string): string {
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  return `${title.trim() || "未命名"}（冲突副本 ${stamp}）`;
}

export async function runSync(): Promise<SyncReport> {
  const config = readStorageConfig();
  if (!s3Ready(config)) throw new Error("尚未配置 S3 文件存储");
  if (running) throw new Error("同步正在进行中");
  running = true;
  const currentDeviceId = deviceId();
  const report: SyncReport = {
    ok: true,
    deviceId: currentDeviceId,
    pushed: 0,
    pulled: 0,
    conflicts: 0,
    conflictPages: [],
    skipped: 0,
    deleted: 0,
    errors: [],
    finishedAt: nowIso(),
  };

  try {
    const remotePages = await readRemotePages();
    const remoteTombs = await readRemoteTombstones();
    const localPages = listPages();
    const localById = new Map(localPages.map((page) => [page.id, page]));
    const states = stateMap();

    for (const pageId of remoteTombs) {
      const local = localById.get(pageId);
      if (!local) continue;
      if (local.locked) {
        report.skipped += 1;
        continue;
      }
      archivePage(pageId);
      clearState(pageId);
      report.deleted += 1;
    }

    for (const page of localPages) {
      if (page.locked) {
        report.skipped += 1;
        continue;
      }
      try {
        const doc = getDoc(page.id);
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
          const copy = createPage({
            title: conflictTitle(page.title),
            parentId: page.parentId,
            icon: page.icon,
            workspaceId: page.workspaceId,
          });
          saveDoc(copy.id, doc ?? "[]");
          const copyPage = getPage(copy.id)!;
          const copyHash = hashPage(copyPage, doc);
          await pushPage(copyPage, doc, copyHash, currentDeviceId);
          report.conflicts += 1;
          report.conflictPages.push({
            id: copy.id,
            title: copyPage.title,
          });
          report.pushed += 1;
          applyRemotePage(remote);
          saveState(page.id, remote.rev ?? "", remote.hash ?? "", remote.hash ?? "");
          report.pulled += 1;
          continue;
        }

        if (!localChanged && remoteChanged) {
          applyRemotePage(remote);
          saveState(page.id, remote.rev ?? "", remote.hash ?? "", remote.hash ?? "");
          report.pulled += 1;
          continue;
        }

        if (localChanged) {
          await pushPage(page, doc, hash, currentDeviceId);
          report.pushed += 1;
        } else if (state && remote.hash && state.remoteHash !== remote.hash) {
          saveState(page.id, remote.rev ?? "", remote.hash, hash);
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
        applyRemotePage(remote);
        saveState(remote.id, remote.rev ?? "", remote.hash ?? "", remote.hash ?? "");
        report.pulled += 1;
      } catch (error) {
        report.ok = false;
        report.errors.push(`${remote.id}: ${(error as Error).message}`);
      }
    }

    report.deleted += await uploadLocalTombstones();
    report.finishedAt = nowIso();
    getDb()
      .prepare(
        "INSERT INTO meta (key, value) VALUES ('sync_last_report', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      )
      .run(JSON.stringify(report));
    return report;
  } finally {
    running = false;
  }
}

export async function syncStatus(): Promise<{
  configured: boolean;
  deviceId: string;
  last: SyncReport | null;
}> {
  const config = readStorageConfig();
  const row = getDb()
    .prepare("SELECT value FROM meta WHERE key = 'sync_last_report'")
    .get() as { value?: string } | undefined;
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
    deviceId: await Promise.resolve(deviceId()),
    last,
  };
}
