"use client";

import { useEffect, useState } from "react";
import { History, RotateCcw } from "@/components/ui/icons";
import { Modal } from "./modal";
import type { PageVersion } from "@/lib/types";
import { longDate, relativeTime } from "@/lib/utils";

export function VersionsDialog({
  pageId,
  open,
  onClose,
  onRestored,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
  onRestored: (doc: string) => void;
}) {
  const [versions, setVersions] = useState<PageVersion[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch(`/api/pages/${pageId}/versions`);
    const data = (await res.json()) as { versions: PageVersion[] };
    setVersions(data.versions);
  }

  useEffect(() => {
    if (open) void load();
  }, [open, pageId]);

  async function snapshot() {
    setBusy(true);
    try {
      await fetch(`/api/pages/${pageId}/versions`, { method: "POST" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function restore(versionId: string) {
    setBusy(true);
    try {
      const res = await fetch(
        `/api/pages/${pageId}/versions/${versionId}/restore`,
        { method: "POST" },
      );
      const data = (await res.json()) as { doc?: string };
      if (data.doc) {
        onRestored(data.doc);
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="历史版本" width={520}>
      <div className="flex items-center justify-between">
        <p className="text-[12.5px] text-faint">
          编辑时每 15 分钟自动存一版，最多保留 50 版。
        </p>
        <button
          onClick={snapshot}
          disabled={busy}
          className="ghost-btn shrink-0 px-2"
        >
          <History size={13} />
          存为版本
        </button>
      </div>

      <div className="mt-3 divide-y divide-line">
        {versions.length === 0 && (
          <p className="py-6 text-center text-[12.5px] text-faint">
            还没有历史版本
          </p>
        )}
        {versions.map((version) => (
          <div key={version.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-[13px]">{longDate(version.createdAt)}</p>
              <p className="text-[11.5px] text-faint">
                {relativeTime(version.createdAt)}
              </p>
            </div>
            <button
              onClick={() => restore(version.id)}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
            >
              <RotateCcw size={12} />
              恢复
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
