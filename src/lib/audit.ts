import fs from "node:fs/promises";
import path from "node:path";
import { getDataDir, newId, nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type AuditEvent = {
  id: string;
  actor: string;
  actorName: string | null;
  action: string;
  target: string;
  detail: string;
  pageTitle: string | null;
  pageArchived: boolean;
  createdAt: string;
};

export type AuditGroup = "all" | "page" | "share" | "member" | "backup" | "other";

export type AuditQuery = {
  limit?: number;
  offset?: number;
  group?: AuditGroup;
};

export type AuditPage = {
  events: AuditEvent[];
  /** Total rows in the table, regardless of the group filter. */
  total: number;
  /** Rows matching the group filter. */
  matched: number;
};

const GROUP_SQL: Record<Exclude<AuditGroup, "all">, string> = {
  page: "(a.action LIKE 'page.%' AND a.action NOT LIKE 'page.share.%')",
  share: "a.action LIKE 'page.share.%'",
  member: "a.action LIKE 'member.%'",
  backup:
    "(a.action LIKE 'backup.%' OR a.action LIKE 'import.%' OR a.action LIKE 'database.restore%')",
  other:
    "(a.action NOT LIKE 'page.%' AND a.action NOT LIKE 'member.%' AND a.action NOT LIKE 'backup.%' AND a.action NOT LIKE 'import.%' AND a.action NOT LIKE 'database.restore%')",
};

export function isAuditGroup(value: unknown): value is AuditGroup {
  return (
    value === "all" ||
    value === "page" ||
    value === "share" ||
    value === "member" ||
    value === "backup" ||
    value === "other"
  );
}

export type LogAuditInput = {
  action: string;
  target?: string;
  detail?: string;
  actor?: string;
  /** Skip the event when the same action/target/actor was logged recently. */
  dedupeMs?: number;
};

export async function logAudit(input: LogAuditInput): Promise<void> {
  const db = getAsyncDbAdapter();
  const actor = input.actor ?? "本机用户";
  const target = input.target ?? "";
  if (input.dedupeMs && target) {
    const last = await db
      .get<{ created_at?: unknown }>(
        "SELECT created_at FROM audit_events WHERE action = ? AND target = ? AND actor = ? ORDER BY created_at DESC LIMIT 1",
        [input.action, target, actor],
      )
      .catch(() => undefined);
    const at = last?.created_at
      ? new Date(last.created_at as string | Date).getTime()
      : NaN;
    if (Number.isFinite(at) && Date.now() - at < input.dedupeMs) return;
  }
  await db
    .run(
      "INSERT INTO audit_events (id, actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [newId(), actor, input.action, target, input.detail ?? "", nowIso()],
    )
    .catch(() => {
      /* audit is best-effort */
    });
}

function toEvent(row: Record<string, unknown>): AuditEvent {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at ?? "");
  return {
    id: String(row.id),
    actor: String(row.actor ?? ""),
    actorName: row.actor_name ? String(row.actor_name) : null,
    action: String(row.action ?? ""),
    target: String(row.target ?? ""),
    detail: String(row.detail ?? ""),
    pageTitle: row.page_title != null ? String(row.page_title) : null,
    pageArchived: row.page_archived_at != null,
    createdAt,
  };
}

export async function listAudit(query: AuditQuery = {}): Promise<AuditPage> {
  const db = getAsyncDbAdapter();
  const limit = Math.min(Math.max(Math.trunc(query.limit ?? 30), 1), 200);
  const offset = Math.max(Math.trunc(query.offset ?? 0), 0);
  const group = query.group ?? "all";
  const where = group === "all" ? "" : ` WHERE ${GROUP_SQL[group]}`;
  const totalRow = await db.get<{ n?: unknown }>(
    "SELECT COUNT(*) AS n FROM audit_events a",
  );
  const matchedRow = await db.get<{ n?: unknown }>(
    `SELECT COUNT(*) AS n FROM audit_events a${where}`,
  );
  const rows = await db.all<Record<string, unknown>>(
    `SELECT a.id, a.actor, a.action, a.target, a.detail, a.created_at,
            p.title AS page_title, p.archived_at AS page_archived_at,
            acc.display_name AS actor_name
       FROM audit_events a
       LEFT JOIN pages p ON p.id = a.target
       LEFT JOIN accounts acc ON acc.username = a.actor
      ${where}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ? OFFSET ?`,
    [limit, offset],
  );
  return {
    events: rows.map(toEvent),
    total: Number(totalRow?.n ?? 0),
    matched: Number(matchedRow?.n ?? 0),
  };
}

/**
 * Write every event to a JSON file under data/audit, then delete the table.
 * The clear itself is recorded afterwards so the wipe stays traceable.
 */
export async function clearAudit(
  actor?: string,
): Promise<{ deleted: number; snapshot: string }> {
  const db = getAsyncDbAdapter();
  const rows = await db.all<Record<string, unknown>>(
    "SELECT id, actor, action, target, detail, created_at FROM audit_events ORDER BY created_at DESC",
  );
  const dir = path.join(getDataDir(), "audit");
  await fs.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const name = `audit-${stamp}.json`;
  await fs.writeFile(
    path.join(dir, name),
    JSON.stringify(
      {
        format: "shiguang-audit",
        version: 1,
        exportedAt: new Date().toISOString(),
        events: rows,
      },
      null,
      2,
    ),
    "utf8",
  );
  await db.run("DELETE FROM audit_events");
  await logAudit({
    action: "audit.clear",
    detail: `${rows.length} 条 · 快照 ${name}`,
    actor,
  });
  return { deleted: rows.length, snapshot: name };
}
