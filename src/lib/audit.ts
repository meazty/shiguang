import { getDb, newId, nowIso } from "./db";

export type AuditEvent = {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
};

export function logAudit(input: {
  action: string;
  target?: string;
  detail?: string;
  actor?: string;
}): void {
  try {
    getDb()
      .prepare(
        "INSERT INTO audit_events (id, actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(
        newId(),
        input.actor ?? "本机用户",
        input.action,
        input.target ?? "",
        input.detail ?? "",
        nowIso(),
      );
  } catch {
    /* audit is best-effort */
  }
}

export function listAudit(limit = 50): AuditEvent[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM audit_events ORDER BY created_at DESC LIMIT ?",
    )
    .all(Math.min(Math.max(limit, 1), 200)) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    actor: String(row.actor ?? ""),
    action: String(row.action ?? ""),
    target: String(row.target ?? ""),
    detail: String(row.detail ?? ""),
    createdAt: String(row.created_at ?? ""),
  }));
}
