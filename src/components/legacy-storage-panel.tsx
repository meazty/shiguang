"use client";

import { useEffect, useState } from "react";
import { Archive } from "@/components/ui/icons";

type Section = {
  pending: number;
  migrated: number;
  deduplicated: number;
  conflicts: number;
  failed: number;
  bytes: number;
};

type Report = {
  executed: boolean;
  owner: { id: string; username: string } | null;
  ownerMissing: boolean;
  changed: boolean;
  uploads: Section;
  backups: Section;
  errors: Array<{ section: string; name: string; message: string }>;
  conflicts: Array<{ section: string; name: string; reason: string }>;
};

function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function LegacyStoragePanel() {
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    try {
      const response = await fetch("/api/storage/legacy-migration");
      const data = (await response.json()) as Report & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "检查失败");
      setReport(data);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function migrate() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/storage/legacy-migration", {
        method: "POST",
      });
      const data = (await response.json()) as Report & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "迁移失败");
      setReport(data);
      const migrated = data.uploads.migrated + data.backups.migrated;
      setMessage(
        migrated > 0
          ? `已迁移 ${data.uploads.migrated} 个附件、${data.backups.migrated} 个备份（${sizeText(
              data.uploads.bytes + data.backups.bytes,
            )}）`
          : "没有需要迁移的文件",
      );
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!report) {
    return (
      <p className="pt-2 text-[12px] text-faint">
        {message ?? "正在检查旧文件…"}
      </p>
    );
  }

  const pending = report.uploads.pending + report.backups.pending;
  const issues = report.errors.length + report.conflicts.length;

  return (
    <div className="space-y-3 pt-4">
      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13.5px] font-medium text-ink">
              <Archive size={15} />
              旧版附件与备份
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-faint">
              {pending === 0
                ? "没有需要迁移的旧文件"
                : `待迁移：附件 ${report.uploads.pending} 个、备份 ${report.backups.pending} 个`}
            </p>
          </div>
          <button
            type="button"
            disabled={busy || pending === 0}
            onClick={() => void migrate()}
            className="lm-btn-accent flex h-8 shrink-0 items-center px-3 text-[12.5px] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "迁移中…" : "立即迁移"}
          </button>
        </div>
      </div>

      {issues > 0 && (
        <p className="text-[11.5px] leading-relaxed text-amber-600 dark:text-amber-400">
          {report.conflicts.length} 个同名文件已保留副本，
          {report.errors.length} 个文件迁移失败；原文件不会被删除，可稍后重试。
        </p>
      )}
      <p className="text-[11.5px] leading-relaxed text-faint">
        旧附件移入管理员账号目录并保留兼容索引；旧备份移入
        backups/admin。复制校验成功后才删除原文件，失败可重新执行。
      </p>
      {message && <p className="text-[12px] text-muted">{message}</p>}
    </div>
  );
}
