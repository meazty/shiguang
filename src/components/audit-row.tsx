"use client";

import {
  auditClock,
  auditGroupOf,
  auditLabel,
  auditObject,
  auditSuffix,
} from "@/lib/audit-format";

export type AuditEventView = {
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

export function AuditRow({ event }: { event: AuditEventView }) {
  const object = auditObject(event);
  const suffix = auditSuffix(event);
  const actor =
    event.actorName?.trim() ||
    (event.actor && event.actor !== "本机用户" ? event.actor : "");
  const meta = [suffix, actor].filter(Boolean).join(" · ");
  const linkable =
    Boolean(event.pageTitle) &&
    !event.pageArchived &&
    auditGroupOf(event.action) !== "member" &&
    event.target;
  const body = (
    <div className="flex items-start justify-between gap-3 border-t border-line px-1 py-2.5 transition-colors hover:bg-hover">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-surface px-2 text-[10.5px] text-muted">
            {auditLabel(event.action)}
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">
            {object || "—"}
          </span>
        </div>
        {meta && (
          <p className="mt-1 truncate pl-0.5 text-[10.5px] text-faint">
            {meta}
          </p>
        )}
      </div>
      <span className="shrink-0 pt-0.5 text-[10.5px] tabular-nums text-faint">
        {auditClock(event.createdAt)}
      </span>
    </div>
  );
  return linkable ? (
    <a href={`/p/${event.target}`} className="block">
      {body}
    </a>
  ) : (
    <div>{body}</div>
  );
}
