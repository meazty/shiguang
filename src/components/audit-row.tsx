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

export function AuditRow({
  event,
  compact = false,
}: {
  event: AuditEventView;
  compact?: boolean;
}) {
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
    <div className="rounded-[var(--lm-radius-control)] px-2 py-1.5 transition-colors hover:bg-hover">
      <div
        className={
          compact
            ? "flex items-center gap-2 text-[11.5px]"
            : "flex items-center gap-2 text-[13px]"
        }
      >
        <span
          className={
            compact
              ? "w-[78px] shrink-0 text-muted"
              : "w-[96px] shrink-0 text-muted"
          }
        >
          {auditLabel(event.action)}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink">
          {object || "—"}
        </span>
        <span className="shrink-0 tabular-nums text-[10.5px] text-faint">
          {auditClock(event.createdAt)}
        </span>
      </div>
      {meta && (
        <p
          className={
            compact
              ? "mt-0.5 truncate pl-[86px] text-[10.5px] text-faint"
              : "mt-0.5 truncate pl-[104px] text-[11px] text-faint"
          }
        >
          {meta}
        </p>
      )}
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
