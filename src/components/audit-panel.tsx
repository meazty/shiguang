"use client";

import { useEffect, useState } from "react";
import { AuditRow, type AuditEventView } from "@/components/audit-row";
import { useConfirm } from "@/components/ui/confirm";
import {
  AUDIT_FILTERS,
  groupAuditByDay,
  type AuditGroup,
} from "@/lib/audit-format";

const PAGE_SIZE = 30;

type Notice = { kind: "ok" | "error"; text: string } | null;

export function AuditPanel() {
  const confirm = useConfirm();
  const [group, setGroup] = useState<AuditGroup>("all");
  const [offset, setOffset] = useState(0);
  const [events, setEvents] = useState<AuditEventView[]>([]);
  const [total, setTotal] = useState(0);
  const [matched, setMatched] = useState(0);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/audit?limit=${PAGE_SIZE}&offset=${offset}&group=${group}`)
      .then((response) => response.json())
      .then(
        (data: { events?: AuditEventView[]; total?: number; matched?: number }) => {
          if (cancelled) return;
          setEvents(data.events ?? []);
          setTotal(Number(data.total ?? 0));
          setMatched(Number(data.matched ?? 0));
        },
      )
      .catch(() => {
        if (!cancelled) setNotice({ kind: "error", text: "读取审计失败" });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [group, offset, reloadKey]);

  const chooseGroup = (next: AuditGroup) => {
    setGroup(next);
    setOffset(0);
  };

  const clear = async () => {
    const ok = await confirm({
      title: "清空审计记录",
      description:
        "清空前会先把全部记录导出为 JSON 快照保存在数据目录 audit/ 下，然后删除所有审计行。清空动作本身会留下一条记录。确定继续吗？",
      confirmLabel: "导出并清空",
      danger: true,
    });
    if (!ok) return;
    setClearing(true);
    setNotice(null);
    try {
      const response = await fetch("/api/audit", { method: "DELETE" });
      const data = (await response.json()) as {
        ok?: boolean;
        deleted?: number;
        snapshot?: string;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setNotice({ kind: "error", text: data.error ?? "清空失败" });
        return;
      }
      setNotice({
        kind: "ok",
        text: `已清空 ${data.deleted ?? 0} 条，快照：${data.snapshot ?? ""}`,
      });
      setOffset(0);
      setReloadKey((value) => value + 1);
    } catch {
      setNotice({ kind: "error", text: "清空失败" });
    } finally {
      setClearing(false);
    }
  };

  const start = matched === 0 ? 0 : offset + 1;
  const end = offset + events.length;
  const pages = Math.max(1, Math.ceil(matched / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const days = groupAuditByDay(events);

  return (
    <div className="pt-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {AUDIT_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => chooseGroup(item.id)}
            className={
              group === item.id
                ? "rounded-full border border-line bg-active px-2.5 py-1 text-[11.5px] text-ink"
                : "rounded-full border border-line px-2.5 py-1 text-[11.5px] text-faint transition-colors hover:bg-hover hover:text-ink"
            }
          >
            {item.label}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-faint">共 {matched} 条</span>
      </div>

      {notice && (
        <p
          className={
            notice.kind === "ok"
              ? "mt-3 rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2 text-[12px] text-muted"
              : "mt-3 rounded-[var(--lm-radius-control)] border border-danger/40 px-3 py-2 text-[12px] text-danger"
          }
        >
          {notice.text}
        </p>
      )}

      <div className="mt-3 min-h-[240px] rounded-[var(--lm-radius-card)] border border-line px-2 py-1">
        {loading && events.length === 0 ? (
          <p className="py-10 text-center text-[12px] text-faint">读取中…</p>
        ) : events.length === 0 ? (
          <p className="py-10 text-center text-[12px] text-faint">
            {total === 0 ? "还没有操作记录" : "没有这一类记录"}
          </p>
        ) : (
          days.map((day) => (
            <div key={day.key}>
              <p className="px-2 pb-0.5 pt-3 text-[10.5px] font-medium text-faint">
                {day.label}
              </p>
              {day.events.map((event) => (
                <AuditRow key={event.id} event={event} />
              ))}
            </div>
          ))
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void clear()}
          disabled={clearing || total === 0}
          className="h-8 shrink-0 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {clearing ? "清空中…" : "清空审计"}
        </button>
        <span className="flex items-center gap-2 text-[12px] text-faint">
          <span className="tabular-nums">
            {matched === 0 ? "0 条" : `第 ${start}–${end} 条 · 共 ${matched} 条`}
          </span>
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            上一页
          </button>
          <span className="tabular-nums">
            {currentPage} / {pages}
          </span>
          <button
            type="button"
            disabled={end >= matched}
            onClick={() => setOffset(offset + PAGE_SIZE)}
            className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            下一页
          </button>
        </span>
      </div>
    </div>
  );
}
