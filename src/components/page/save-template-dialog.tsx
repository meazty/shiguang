"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/page/modal";
import { FileText } from "@/components/ui/icons";
import { getActiveWorkspaceId } from "@/lib/active-workspace";

export function SaveTemplateDialog({
  open,
  defaultName,
  icon,
  doc,
  workspaceId,
  onClose,
}: {
  open: boolean;
  defaultName: string;
  icon: string | null;
  doc: string;
  workspaceId?: string | null;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(defaultName.trim() || "未命名模板");
    setDescription("");
    setError(null);
    setBusy(false);
  }, [open, defaultName]);

  async function save() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/templates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          icon,
          title: defaultName,
          doc,
          workspaceId: workspaceId ?? getActiveWorkspaceId(),
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "保存失败");
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="存为模板" width={440}>
      <div className="flex items-center gap-2 rounded-[var(--lm-radius-control)] bg-surface px-3 py-2 text-[11.5px] text-faint">
        <FileText size={14} />
        保存当前页面的标题、图标与全部内容，之后可在新建页面时选择。
      </div>

      <label className="mt-3 block text-[12px] text-muted">
        模板名称
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void save();
            }
          }}
          maxLength={40}
          className="lm-field mt-1 h-9 w-full px-2.5 text-[13px] outline-none"
        />
      </label>

      <label className="mt-3 block text-[12px] text-muted">
        说明（可选）
        <input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={120}
          placeholder="例如：每周一的项目同步"
          className="lm-field mt-1 h-9 w-full px-2.5 text-[13px] outline-none placeholder:text-faint"
        />
      </label>

      {error && (
        <p className="mt-2 text-[11.5px] text-danger">{error}</p>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="lm-btn-secondary transition-colors"
        >
          取消
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!name.trim() || busy}
          className="h-8 rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "保存中…" : "保存模板"}
        </button>
      </div>
    </Modal>
  );
}
