"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2, Trash2 } from "@/components/ui/icons";
import { Modal } from "./modal";

export function ShareDialog({
  pageId,
  open,
  onClose,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    fetch(`/api/pages/${pageId}/share`)
      .then((r) => r.json())
      .then((data: { share: { token: string } | null }) =>
        setToken(data.share?.token ?? null),
      )
      .catch(() => setToken(null));
  }, [open, pageId]);

  const url =
    typeof window !== "undefined" && token
      ? `${window.location.origin}/s/${token}`
      : "";

  async function create() {
    setBusy(true);
    try {
      const res = await fetch(`/api/pages/${pageId}/share`, { method: "POST" });
      const data = (await res.json()) as { share: { token: string } };
      setToken(data.share.token);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    setBusy(true);
    try {
      await fetch(`/api/pages/${pageId}/share`, { method: "DELETE" });
      setToken(null);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Modal open={open} onClose={onClose} title="分享页面" width={520}>
      <p className="text-[13px] leading-relaxed text-muted">
        生成一个只读链接，任何人打开都能查看这篇笔记，但不能编辑。
      </p>

      {token ? (
        <div className="mt-4 space-y-3">
          <div className="lm-field-wrap flex items-center gap-2 rounded-md px-2.5 py-1.5">
            <Link2 size={14} className="shrink-0 text-faint" />
            <input
              readOnly
              value={url}
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-muted outline-none"
            />
            <button
              onClick={copy}
              className="ghost-btn h-7 shrink-0 px-2"
              title="复制链接"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "已复制" : "复制"}
            </button>
          </div>
          <button
            onClick={revoke}
            disabled={busy}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-danger transition-opacity hover:opacity-80 disabled:opacity-50"
          >
            <Trash2 size={13} />
            撤销分享链接
          </button>
        </div>
      ) : (
        <button
          onClick={create}
          disabled={busy}
          className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 text-[13px] font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Link2 size={14} />
          创建只读链接
        </button>
      )}
    </Modal>
  );
}
