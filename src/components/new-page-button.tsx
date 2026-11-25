"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "@/components/ui/icons";
import { Modal } from "@/components/page/modal";
import { PAGE_TEMPLATES, templateBlocks, type PageTemplate } from "@/lib/templates";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import { cn } from "@/lib/utils";

export function NewPageButton({
  parentId = null,
  className,
  iconSize = 14,
}: {
  parentId?: string | null;
  className?: string;
  iconSize?: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function create(template: PageTemplate) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          parentId,
          title: template.title,
          icon: template.icon,
          workspaceId: getActiveWorkspaceId(),
          doc: templateBlocks(template),
        }),
      });
      const data = (await res.json()) as { page: { id: string } };
      setOpen(false);
      router.push(`/p/${data.page.id}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        disabled={busy}
        className={cn(
          "inline-flex items-center gap-1.5",
          className ??
            "h-8 rounded-md bg-accent px-3 text-[13px] font-medium text-white shadow-[0_1px_2px_rgba(35,131,226,0.35)] transition-opacity hover:opacity-90 disabled:opacity-50",
        )}
      >
        <Plus size={iconSize} />
        新建页面
      </button>

      <Modal
        open={open}
        onClose={() => (busy ? undefined : setOpen(false))}
        title="选择模板"
        width={560}
      >
        <div className="grid grid-cols-2 gap-2.5 pb-1">
          {PAGE_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              disabled={busy}
              onClick={() => void create(template)}
              className="flex items-start gap-3 rounded-[var(--lm-radius-card)] border border-line p-3 text-left transition-colors hover:bg-hover disabled:opacity-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-[18px]">
                {template.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-ink">
                  {template.name}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-relaxed text-faint">
                  {template.description}
                </span>
              </span>
            </button>
          ))}
        </div>
        <p className="pt-2 text-[11px] text-faint">
          模板会创建为一个新页面，之后可以随意修改。
        </p>
      </Modal>
    </>
  );
}
