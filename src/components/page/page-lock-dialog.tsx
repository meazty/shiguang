"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/page/modal";
import { Lock } from "@/components/ui/icons";

export function PageLockDialog({
  open,
  onClose,
  pageId,
  locked,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  pageId: string;
  locked: boolean;
  onChanged: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setConfirm("");
    setHint("");
    setError(null);
    setBusy(false);
    setRecoveryCode(null);
    setCopied(false);
  }, [open]);

  async function submit(
    action: "lock" | "remove" | "relock",
  ): Promise<void> {
    if (busy) return;
    if (action === "lock") {
      if (password.length < 4) {
        setError("密码至少 4 位");
        return;
      }
      if (password !== confirm) {
        setError("两次输入的密码不一致");
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/pages/${pageId}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, password, hint }),
      });
      const data = (await response.json()) as {
        error?: string;
        recoveryCode?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "操作失败");
      if (action === "lock" && data.recoveryCode) {
        setRecoveryCode(data.recoveryCode);
        return;
      }
      onClose();
      onChanged();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={locked ? "页面锁" : "锁定页面"}
      width={400}
    >
      <div className="pt-1">
        {recoveryCode ? (
          <div className="py-1 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Lock size={18} />
            </div>
            <h3 className="mt-3 text-[14px] font-medium">页面已锁定</h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-faint">
              恢复码只显示这一次，请保存到安全的地方。
              <br />
              忘记密码时可以用它移除页面锁。
            </p>
            <code className="mt-4 block rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2.5 font-mono text-[15px] tracking-[0.12em] text-ink">
              {recoveryCode}
            </code>
            <div className="mt-2 flex items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(recoveryCode)
                    .then(() => setCopied(true))
                    .catch(() => undefined);
                }}
                className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                {copied ? "已复制" : "复制恢复码"}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onChanged();
              }}
              className="mt-4 h-8 w-full rounded-[var(--lm-radius-control)] bg-accent text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
            >
              我已保存，完成
            </button>
          </div>
        ) : (
          <>
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted">
            <Lock size={16} />
          </span>
          <p className="pt-0.5 text-[12.5px] leading-relaxed text-muted">
            {locked
              ? "页面内容已由服务端保护。取消锁定需要输入当前密码。"
              : "锁定后，打开页面需要输入密码；正文、历史版本与评论接口也会一并拦截。"}
          </p>
        </div>

        {!locked ? (
          <div className="mt-4 space-y-2.5">
            <input
              autoFocus
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="设置密码（至少 4 位）"
              className="lm-field h-9 w-full px-3 text-[13px] outline-none"
            />
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="再次输入密码"
              className="lm-field h-9 w-full px-3 text-[13px] outline-none"
            />
            <input
              value={hint}
              onChange={(event) => setHint(event.target.value)}
              placeholder="密码提示（可选）"
              maxLength={80}
              className="lm-field h-9 w-full px-3 text-[13px] outline-none"
            />
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="输入当前密码以取消锁定"
              className="lm-field h-9 w-full px-3 text-[13px] outline-none"
            />
          </div>
        )}

        {error && <p className="mt-2 text-[11.5px] text-danger">{error}</p>}

        <div className="mt-4 flex items-center justify-end gap-1.5">
          {locked ? (
            <>
              <button
                type="button"
                onClick={() => void submit("relock")}
                disabled={busy}
                className="h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                重新锁定
              </button>
              <button
                type="button"
                onClick={() => void submit("remove")}
                disabled={busy || !password}
                className="h-8 rounded-[var(--lm-radius-control)] bg-danger px-3 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "处理中…" : "取消锁定"}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-[var(--lm-radius-control)] px-3 text-[12px] text-faint transition-colors hover:bg-hover hover:text-ink"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void submit("lock")}
                disabled={busy}
                className="h-8 rounded-[var(--lm-radius-control)] bg-accent px-3 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "锁定中…" : "锁定页面"}
              </button>
            </>
          )}
        </div>
          </>
        )}
      </div>
    </Modal>
  );
}
