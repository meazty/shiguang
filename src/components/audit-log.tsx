"use client";

import { useEffect, useState } from "react";


type Event = {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
};

const LABELS: Record<string, string> = {
  "page.save": "保存页面",
  "page.create": "新建页面",
  "member.add": "添加成员",
  "member.update": "修改成员",
  "member.remove": "移除成员",
};

export function AuditLog() {
  const [events, setEvents] = useState<Event[] | null>(null);

  useEffect(() => {
    fetch("/api/audit?limit=30")
      .then((response) => response.json())
      .then((data: { events?: Event[] }) => setEvents(data.events ?? []))
      .catch(() => setEvents([]));
  }, []);

  if (events === null) {
    return <p className="pt-4 text-[12px] text-faint">读取中…</p>;
  }
  if (events.length === 0) {
    return (
      <p className="pt-4 text-[12px] leading-relaxed text-faint">
        还没有操作记录。保存页面或修改成员后会出现在这里。
      </p>
    );
  }

  return (
    <div className="space-y-1 pt-4">
      {events.map((event) => (
        <div
          key={event.id}
          className="flex items-center gap-2 rounded-[var(--lm-radius-control)] px-1.5 py-1.5 text-[11.5px] hover:bg-hover"
        >
          <span className="shrink-0 text-muted">
            {LABELS[event.action] ?? event.action}
          </span>
          <span className="min-w-0 flex-1 truncate text-faint">
            {event.detail || event.target}
          </span>
          <span className="shrink-0 text-[10.5px] text-faint">
            {new Date(event.createdAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      ))}
    </div>
  );
}
