"use client";

import Link from "next/link";

export type UsageReference = {
  pageId: string;
  title: string;
  kind: string;
};

export function UsageLocations({
  loading,
  references,
  onClose,
  emptyText = "还没有页面引用这个文件。",
  details = [],
  detailRefs = [],
}: {
  loading: boolean;
  references: UsageReference[];
  onClose: () => void;
  emptyText?: string;
  details?: Array<{ label: string; count: number }>;
  detailRefs?: Array<{
    label: string;
    pageId: string | null;
    title: string;
  }>;
}) {
  return (
    <div className="mt-2 rounded-[var(--lm-radius-control)] border border-line bg-surface p-2.5">
      <div className="flex items-center justify-between">
        <p className="text-[11.5px] font-medium text-ink">使用位置</p>
        <button
          type="button"
          onClick={onClose}
          className="text-[10.5px] text-faint hover:text-ink"
        >
          收起
        </button>
      </div>
      {loading ? (
        <p className="py-1.5 text-[11px] text-faint">正在查找…</p>
      ) : references.length === 0 ? (
        <p className="py-1.5 text-[11px] text-faint">{emptyText}</p>
      ) : (
        <div className="mt-1 space-y-0.5">
          {references.map((reference) => (
            <Link
              key={reference.pageId}
              href={`/p/${reference.pageId}`}
              className="flex items-center gap-2 rounded px-1 py-1 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              <span className="min-w-0 flex-1 truncate">
                {reference.title}
              </span>
              <span className="shrink-0 text-[10px] text-faint">
                {reference.kind}
              </span>
            </Link>
          ))}
        </div>
      )}
      {details.length > 0 && (
        <p className="mt-1.5 border-t border-line pt-1.5 text-[10.5px] leading-relaxed text-faint">
          其他引用：
          {details.map((item) => `${item.label} ${item.count}`).join(" · ")}
        </p>
      )}
      {detailRefs.length > 0 && (
        <div className="mt-1 space-y-0.5">
          {detailRefs.map((ref, index) =>
            ref.pageId ? (
              <Link
                key={`${ref.label}-${ref.pageId}-${index}`}
                href={`/p/${ref.pageId}`}
                className="flex items-center gap-2 rounded px-1 py-0.5 text-[10.5px] text-faint transition-colors hover:bg-hover hover:text-ink"
              >
                <span className="min-w-0 flex-1 truncate">{ref.title}</span>
                <span className="shrink-0">{ref.label}</span>
              </Link>
            ) : (
              <p
                key={`${ref.label}-${ref.title}-${index}`}
                className="flex items-center gap-2 px-1 py-0.5 text-[10.5px] text-faint"
              >
                <span className="min-w-0 flex-1 truncate">{ref.title}</span>
                <span className="shrink-0">{ref.label}</span>
              </p>
            ),
          )}
        </div>
      )}
    </div>
  );
}
