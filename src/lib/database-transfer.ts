import { getAsyncDbAdapter } from "@/lib/db/client";
import { newId, nowIso } from "@/lib/db";
import {
  getDatabase,
  type DatabaseData,
} from "@/lib/databases";

export type DatabaseExportPayload = {
  format: "shiguang-database";
  version: 1;
  exportedAt: string;
  database: DatabaseData;
};

export async function exportDatabase(
  databaseId: string,
): Promise<DatabaseExportPayload | null> {
  const database = await getDatabase(databaseId);
  if (!database) return null;
  return {
    format: "shiguang-database",
    version: 1,
    exportedAt: nowIso(),
    database,
  };
}

/** Create a fresh copy of an exported database under `pageId`. */
export async function restoreDatabase(
  payload: DatabaseExportPayload,
  pageId: string,
): Promise<string | null> {
  const source = payload.database;
  if (!source || !Array.isArray(source.properties)) return null;
  const db = getAsyncDbAdapter();
  const databaseId = newId();
  const now = nowIso();
  await db.run(
    "INSERT INTO databases (id, page_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    [databaseId, pageId, source.title || "数据表格", now, now],
  );
  const propertyMap = new Map<string, string>();
  for (const property of source.properties) {
    const id = newId();
    propertyMap.set(property.id, id);
    await db.run(
      `INSERT INTO database_properties (id, database_id, name, type, options, position)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        databaseId,
        property.name,
        property.type,
        JSON.stringify(property.options ?? {}),
        property.position ?? 0,
      ],
    );
  }
  for (const row of source.rows ?? []) {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row.values ?? {})) {
      data[propertyMap.get(key) ?? key] = value;
    }
    await db.run(
      `INSERT INTO database_rows (id, database_id, data, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        databaseId,
        JSON.stringify(data),
        row.position ?? 0,
        row.createdAt || now,
        now,
      ],
    );
  }
  for (const view of source.views ?? []) {
    await db.run(
      `INSERT INTO database_views (id, database_id, name, type, config, position)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        databaseId,
        view.name || "表格",
        view.type || "table",
        JSON.stringify(view.config ?? {}),
        view.position ?? 0,
      ],
    );
  }
  return databaseId;
}

export function databaseBlocksInDoc(doc: string | null): Array<{
  blockId: string;
  databaseId: string;
}> {
  if (!doc) return [];
  const found: Array<{ blockId: string; databaseId: string }> = [];
  try {
    const walk = (items: unknown) => {
      if (!Array.isArray(items)) return;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const record = raw as Record<string, unknown>;
        const props = (record.props ?? {}) as Record<string, unknown>;
        if (
          record.type === "database" &&
          typeof props.databaseId === "string" &&
          typeof record.id === "string"
        ) {
          found.push({
            blockId: record.id,
            databaseId: props.databaseId,
          });
        }
        walk(record.children);
      }
    };
    walk(JSON.parse(doc));
  } catch {
    /* ignore */
  }
  return found;
}

export function rewriteDatabaseIds(
  doc: string,
  mapping: Map<string, string>,
): string {
  try {
    const parsed = JSON.parse(doc) as unknown;
    const walk = (items: unknown) => {
      if (!Array.isArray(items)) return;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const record = raw as Record<string, unknown>;
        const props = (record.props ?? {}) as Record<string, unknown>;
        if (record.type === "database" && typeof props.databaseId === "string") {
          const next = mapping.get(props.databaseId);
          if (next) record.props = { ...props, databaseId: next };
        }
        walk(record.children);
      }
    };
    walk(parsed);
    return JSON.stringify(parsed);
  } catch {
    return doc;
  }
}

/**
 * Databases still referenced by the doc are kept alive (and revived if they
 * were soft-deleted); the rest are soft-deleted so a stale tab or an offline
 * replay can never physically destroy rows. A background job purges them
 * after the retention window.
 */
export async function cleanupDatabasesForPage(
  pageId: string,
  doc: string,
): Promise<void> {
  const ids = [...new Set(databaseBlocksInDoc(doc).map((block) => block.databaseId))];
  const db = getAsyncDbAdapter();
  const now = nowIso();
  if (ids.length === 0) {
    await db.run(
      "UPDATE databases SET deleted_at = ? WHERE page_id = ? AND deleted_at IS NULL",
      [now, pageId],
    );
    return;
  }
  const placeholders = ids.map(() => "?").join(", ");
  await db.run(
    `UPDATE databases SET deleted_at = NULL WHERE page_id = ? AND id IN (${placeholders}) AND deleted_at IS NOT NULL`,
    [pageId, ...ids],
  );
  await db.run(
    `UPDATE databases SET deleted_at = ? WHERE page_id = ? AND deleted_at IS NULL AND id NOT IN (${placeholders})`,
    [now, pageId, ...ids],
  );
}

export async function purgeDeletedDatabases(days = 30): Promise<number> {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const result = await getAsyncDbAdapter().run(
    "DELETE FROM databases WHERE deleted_at IS NOT NULL AND deleted_at < ?",
    [cutoff],
  );
  return result.changes ?? 0;
}