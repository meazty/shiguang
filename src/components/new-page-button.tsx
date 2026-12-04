"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash } from "@/components/ui/icons";
import { Modal } from "@/components/page/modal";
import { useConfirm } from "@/components/ui/confirm";
import { PAGE_TEMPLATES, templateBlocks, type PageTemplate } from "@/lib/templates";
import type { CustomTemplate } from "@/lib/page-templates";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import { cn } from "@/lib/utils";
import { createLocalPage, openLocalPage } from "@/lib/local-pages";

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
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState<CustomTemplate[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const workspaceId = getActiveWorkspaceId();
    const query = workspaceId
      ? `?workspaceId=${encodeURIComponent(workspaceId)}`
      : "";
    fetch(`/api/templates${query}`)
      .then(async (response) => {
        const data = (await response.json()) as {
          templates?: CustomTemplate[];
        };
        setTemplates(data.templates ?? []);
      })
      .catch(() => setTemplates([]));
  }, [open]);

  function saveLocalDraft(title: string, icon: string | null, doc: unknown[]) {
    const draft = createLocalPage({
      title,
      icon,
      doc,
      parentId,
      workspaceId: getActiveWorkspaceId(),
    });
    setNotice("已保存到本机草稿，可继续编辑");
    setBusy(false);
    setTimeout(() => {
      setOpen(false);
      setNotice(null);
      openLocalPage(draft.id);
    }, 500);
  }

  async function createFrom(
    title: string,
    icon: string | null,
    doc: unknown[],
  ) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    if (!navigator.onLine) {
      saveLocalDraft(title, icon, doc);
      return;
    }
    try {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          parentId,
          title,
          icon,
          workspaceId: getActiveWorkspaceId(),
          doc,
        }),
      });
      if (!res.ok) throw new Error("create failed");
      const data = (await res.json()) as { page: { id: string } };
      setOpen(false);
      router.push(`/p/${data.page.id}`);
      router.refresh();
    } catch {
      saveLocalDraft(title, icon, doc);
    } finally {
      setBusy(false);
    }
  }

  function create(template: PageTemplate) {
    return createFrom(
      template.title,
      template.icon || null,
      templateBlocks(template),
    );
  }

  async function createCustom(template: CustomTemplate) {
    let doc: unknown[] = [];
    try {
      const parsed = JSON.parse(template.doc);
      if (Array.isArray(parsed)) doc = parsed;
    } catch {
      doc = [];
    }
    await createFrom(template.title || template.name, template.icon, doc);
  }

  async function removeCustom(template: CustomTemplate) {
    const ok = await confirm({
      title: "删除模板",
      description: `删除「${template.name}」？已用它创建的页面不受影响。`,
      confirmLabel: "删除模板",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/templates/${template.id}`, { method: "DELETE" });
    setTemplates((current) =>
      current.filter((item) => item.id !== template.id),
    );
  }

  return (
    <>
      <button
        onClick={() => {
          setNotice(null);
          setOpen(true);
        }}
        disabled={busy}
        className={cn(
          "inline-flex items-center gap-1.5",
          className ??
            "lm-btn-accent h-8 rounded-md px-3 text-[13px] font-medium disabled:opacity-50",
        )}
      >
        <Plus size={iconSize} />
        新建页面
      </button>

      <Modal
        open={open}
        onClose={() => (busy ? undefined : setOpen(false))}
        title="选择模板"
        width={600}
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

        {templates.length > 0 && (
          <>
            <p className="mt-4 border-t border-line pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
              我的模板
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {templates.map((template) => (
                <div
                  key={template.id}
                  className="group relative flex items-start gap-3 rounded-[var(--lm-radius-card)] border border-line p-3 transition-colors hover:bg-hover"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void createCustom(template)}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left disabled:opacity-50"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-[18px]">
                      {template.icon ?? "📄"}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-ink">
                        {template.name}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                        {template.description || "自定义模板"}
                      </span>
                    </span>
                  </button>
                  {template.canDelete && (
                    <button
                      type="button"
                      title="删除模板"
                      onClick={() => void removeCustom(template)}
                      className="absolute right-1.5 top-1.5 hidden h-5 w-5 items-center justify-center rounded text-faint transition-colors hover:bg-hover hover:text-danger group-hover:flex"
                    >
                      <Trash size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        <p className="pt-3 text-[11px] text-faint">
          模板会创建为一个新页面，之后可以随意修改。
        </p>
      </Modal>
    </>
  );
}
