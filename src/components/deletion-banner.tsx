"use client";

import { useEffect, useState } from "react";

type Deletion = { requestedAt: string; deleteAt: string } | null;

export function DeletionBanner() {
  const [deletion, setDeletion] = useState<Deletion>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/account/deletion")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { deletion?: Deletion } | null) => {
        if (!active) return;
        setDeletion(data?.deletion ?? null);
        document.documentElement.toggleAttribute(
          "data-deletion-banner",
          Boolean(data?.deletion),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
      document.documentElement.removeAttribute("data-deletion-banner");
    };
  }, []);

  if (!deletion) return null;
  const days = Math.max(
    0,
    Math.ceil((new Date(deletion.deleteAt).getTime() - Date.now()) / 86400000),
  );

  return (
    <div className="fixed inset-x-0 top-0 z-[70] flex h-9 items-center justify-center gap-3 border-b border-danger/20 bg-danger/10 px-3 text-[11.5px] text-danger backdrop-blur-md">
      <span className="truncate">
        账号将在 {new Date(deletion.deleteAt).toLocaleString("zh-CN")} 删除，
        还剩 {days} 天
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await fetch("/api/account/deletion", { method: "DELETE" });
            setDeletion(null);
            document.documentElement.removeAttribute("data-deletion-banner");
            window.location.reload();
          } finally {
            setBusy(false);
          }
        }}
        className="shrink-0 rounded-full border border-danger/40 px-2.5 py-0.5 text-[11px] text-danger hover:bg-danger/10 disabled:opacity-50"
      >
        取消注销
      </button>
    </div>
  );
}
