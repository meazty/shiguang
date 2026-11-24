"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2, Trash2 } from "@/components/ui/icons";
import { Modal } from "./modal";

type Permission = "viewer" | "commenter";

type ShareInfo = {
  token: string;
  permission: Permission;
  expiresAt: string | null;
  hasKey: boolean;
};

const EXPIRY_OPTIONS = [
  { value: "never", label: "永久有效" },
  { value: "1", label: "1 天" },
  { value: "7", label: "7 天" },
  { value: "30", label: "30 天" },
] as const;

export function ShareDialog({
  pageId,
  open,
  onClose,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [share, setShare] = useState<ShareInfo | null>(null);
  const [permission, setPermission] = useState<Permission>("viewer");
  const [expiry, setExpiry] = useState("never");
  const [key, setKey] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setMessage(null);
    setKey("");
    fetch(`/api/pages/${pageId}/share`)
      .then((r) => r.json())
      .then((data: { share?: ShareInfo | null }) => {
        setShare(data.share ?? null);
        if (data.share) {
          setPermission(data.share.permission);
          setExpiry(
            data.share.expiresAt
              ? String(
                  Math.max(
                    1,
                    Math.ceil(
                      (new Date(data.share.expiresAt).getTime() - Date.now()) /
                        86400000,
                    ),
                  ),
                )
              : "never",
          );
        }
      })
      .catch(() => setShare(null));
  }, [open, pageId]);

  const url =
    typeof window !== "undefined" && share
      ? `${window.location.origin}/s/${share.token}`
      : "";

  function expiryValue(): string | null {
    if (expiry === "never") return null;
    return new Date(Date.now() + Number(expiry) * 86400000).toISOString();
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/pages/${pageId}/share`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          permission,
          expiresAt: expiryValue(),
          ...(key ? { accessKey: key } : {}),
        }),
      });
      const data = (await response.json()) as { share?: ShareInfo };
      if (!response.ok || !data.share) throw new Error("保存失败");
      setShare(data.share);
      setKey("");
      setMessage(share ? "已更新分享设置" : "已创建分享链接");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    setBusy(true);
    try {
      await fetch(`/api/pages/${pageId}/share`, { method: "DELETE" });
      setShare(null);
      setMessage("已撤销分享");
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
        生成只读或可评论的链接，可设置有效期与访问密钥。
      </p>

      {(share || true) && (
        <div className="mt-4 space-y-3">
          {share && (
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
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] text-faint">权限</span>
              <select
                value={permission}
                onChange={(event) =>
                  setPermission(event.target.value as Permission)
                }
                className="lm-field h-8 w-full px-2 text-[12.5px] outline-none"
              >
                <option value="viewer">只读</option>
                <option value="commenter">可评论</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] text-faint">有效期</span>
              <select
                value={expiry}
                onChange={(event) => setExpiry(event.target.value)}
                className="lm-field h-8 w-full px-2 text-[12.5px] outline-none"
              >
                {EXPIRY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-[11.5px] text-faint">
                访问密钥{share?.hasKey ? "（已设置，留空保持不变）" : "（可选）"}
              </span>
              <input
                type="password"
                value={key}
                onChange={(event) => setKey(event.target.value)}
                placeholder={share?.hasKey ? "输入新密钥可替换" : "留空表示不需要密钥"}
                className="lm-field h-8 w-full px-2.5 text-[12.5px] outline-none placeholder:text-faint"
              />
            </label>
          </div>

          {message && <p className="text-[11.5px] text-faint">{message}</p>}

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={save}
                disabled={busy}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 text-[13px] font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Link2 size={14} />
                {share ? "保存设置" : "创建分享链接"}
              </button>
              {share && (
                <button
                  onClick={revoke}
                  disabled={busy}
                  className="inline-flex h-8 items-center gap-1.5 text-[12.5px] text-danger transition-opacity hover:opacity-80 disabled:opacity-50"
                >
                  <Trash2 size={13} />
                  撤销
                </button>
              )}
            </div>
            {share?.hasKey && (
              <span className="text-[11px] text-faint">需要密钥访问</span>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
