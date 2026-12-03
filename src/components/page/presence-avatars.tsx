"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { PresenceCursor } from "@/lib/presence";
import { RemoteCursors } from "@/components/page/remote-cursors";

type Viewer = {
  accountId: string;
  username: string;
  name: string;
  editing: boolean;
  cursor: PresenceCursor | null;
};

const HEARTBEAT_MS = 8000;
const VIEWERS_POLL_MS = 2500;

export function PresenceAvatars({
  pageId,
  editing,
  cursor,
}: {
  pageId: string;
  editing: boolean;
  cursor: PresenceCursor | null;
}) {
  const [viewers, setViewers] = useState<Viewer[]>([]);
  const [selfId, setSelfId] = useState<string | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const cursorKey = cursor
    ? `${cursor.blockId}:${cursor.offset}:${cursor.end ?? ""}`
    : "";

  useEffect(() => {
    let active = true;
    const url = `/api/pages/${pageId}/presence`;
    const apply = (data: { selfId?: string | null; viewers?: Viewer[] } | null) => {
      if (!active || !data) return;
      setSelfId(data.selfId ?? null);
      setViewers(data.viewers ?? []);
    };
    const ping = async () => {
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            editing: editingRef.current,
            cursor: cursorRef.current,
          }),
        });
        if (!response.ok) return;
        apply((await response.json()) as {
          selfId?: string | null;
          viewers?: Viewer[];
        });
      } catch {
        /* offline: keep the last known state */
      }
    };
    const poll = async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        apply((await response.json()) as {
          selfId?: string | null;
          viewers?: Viewer[];
        });
      } catch {
        /* offline: keep the last known state */
      }
    };
    setViewers([]);
    setSelfId(null);
    void ping();
    const heartbeat = setInterval(() => void ping(), HEARTBEAT_MS);
    const poller = setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, VIEWERS_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        void fetch(url, { method: "DELETE", keepalive: true });
      } else {
        void ping();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      clearInterval(heartbeat);
      clearInterval(poller);
      document.removeEventListener("visibilitychange", onVisibility);
      void fetch(url, { method: "DELETE", keepalive: true });
    };
  }, [pageId]);

  useEffect(() => {
    const url = `/api/pages/${pageId}/presence`;
    const timer = setTimeout(() => {
      void fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ editing, cursor: cursorRef.current }),
      }).catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [pageId, editing, cursorKey]);

  const others = viewers.filter((viewer) => viewer.accountId !== selfId);
  const editingCount = others.filter((viewer) => viewer.editing).length;
  const shown = others.slice(0, 3);

  return (
    <>
      <RemoteCursors viewers={others} />
      {others.length > 0 && (
        <div
          className="mr-1.5 hidden items-center gap-1 sm:flex"
          title={others
            .map((viewer) => `${viewer.name}${viewer.editing ? "（编辑中）" : ""}`)
            .join("、")}
        >
          <div className="flex items-center -space-x-1.5">
            {shown.map((viewer) => (
              <span
                key={viewer.accountId}
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full border bg-surface text-[10px] font-medium text-muted",
                  viewer.editing ? "border-accent text-accent" : "border-line",
                )}
              >
                {(viewer.name || viewer.username).slice(0, 1)}
              </span>
            ))}
            {others.length > shown.length && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-line bg-surface text-[10px] text-faint">
                +{others.length - shown.length}
              </span>
            )}
          </div>
          {editingCount > 0 && (
            <span className="text-[11px] text-accent">{editingCount} 人编辑中</span>
          )}
        </div>
      )}
    </>
  );
}
