import { newId, nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";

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
  void getAsyncDbAdapter()
    .run(
      "INSERT INTO audit_events (id, actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [
        newId(),
        input.actor ?? "本机用户",
        input.action,
        input.target ?? "",
        input.detail ?? "",
        nowIso(),
      ],
    )
    .catch(() => {
      /* audit is best-effort */
    });
}

export async function listAudit(limit = 50): Promise<AuditEvent[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM audit_events ORDER BY created_at DESC LIMIT ?",
    [Math.min(Math.max(limit, 1), 200)],
  );
  return rows.map((row) => ({
    id: String(row.id),
    actor: String(row.actor ?? ""),
    action: String(row.action ?? ""),
    target: String(row.target ?? ""),
    detail: String(row.detail ?? ""),
    createdAt: String(row.created_at ?? ""),
  }));
}
