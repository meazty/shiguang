"use client";

import { useEffect, useState } from "react";
import { Copy, Logout } from "@/components/ui/icons";

export function AccountSecurity() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyStatus, setKeyStatus] = useState<{ hint: string; createdAt: string; lastUsedAt: string | null } | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/account/access-key")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { key?: { hint: string; createdAt: string; lastUsedAt: string | null } | null } | null) =>
        setKeyStatus(data?.key ?? null),
      )
      .catch(() => undefined);
  }, []);

  async function changePassword() {
    if (next !== confirm) {
      setError("两次新密码不一致");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "修改失败");
      setCurrent("");
      setNext("");
      setConfirm("");
      setMessage("密码已更新");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 pt-4">
      <div className="space-y-2">
        <input
          type="password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          placeholder="当前密码"
          autoComplete="current-password"
          className="lm-field h-9 w-full rounded-md px-3 text-[12.5px] outline-none"
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            placeholder="新密码（至少 6 位）"
            autoComplete="new-password"
            className="lm-field h-9 w-full rounded-md px-3 text-[12.5px] outline-none"
          />
          <input
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="确认新密码"
            autoComplete="new-password"
            className="lm-field h-9 w-full rounded-md px-3 text-[12.5px] outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || !current || !next || !confirm}
            onClick={() => void changePassword()}
            className="lm-btn-accent h-8 px-3 text-[12px] font-medium"
          >
            更新密码
          </button>
          {message && <span className="text-[11.5px] text-accent">{message}</span>}
          {error && <span className="text-[11.5px] text-danger">{error}</span>}
        </div>
      </div>

      <div className="space-y-2 border-t border-line pt-3">
        <p className="text-[12px] font-medium text-ink">个人访问密钥</p>
        <p className="text-[11.5px] leading-relaxed text-faint">
          可只凭密钥登录到当前账号。生成后只显示一次，请立即保存。
        </p>
        {newKey ? (
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded border border-line bg-surface px-2 py-1.5 font-mono text-[11px]">
              {newKey}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(newKey);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
              className="lm-btn-secondary h-7 shrink-0 gap-1 px-2 text-[11px]"
            >
              <Copy size={12} />
              {copied ? "已复制" : "复制"}
            </button>
          </div>
        ) : keyStatus ? (
          <p className="text-[11.5px] text-muted">
            已生成 · 尾号 {keyStatus.hint}
          </p>
        ) : (
          <p className="text-[11.5px] text-faint">尚未生成个人密钥。</p>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={keyBusy}
            onClick={async () => {
              setKeyBusy(true);
              try {
                const response = await fetch("/api/account/access-key", {
                  method: "POST",
                });
                const data = (await response.json()) as {
                  accessKey?: { key: string; hint: string; createdAt: string };
                  error?: string;
                };
                if (!response.ok || !data.accessKey) {
                  throw new Error(data.error ?? "生成失败");
                }
                setNewKey(data.accessKey.key);
                setKeyStatus({
                  hint: data.accessKey.hint,
                  createdAt: data.accessKey.createdAt,
                  lastUsedAt: null,
                });
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setKeyBusy(false);
              }
            }}
            className="lm-btn-accent h-7 px-2.5 text-[11px] font-medium"
          >
            {keyStatus ? "重新生成" : "生成密钥"}
          </button>
          {keyStatus && (
            <button
              type="button"
              disabled={keyBusy}
              onClick={async () => {
                setKeyBusy(true);
                try {
                  await fetch("/api/account/access-key", { method: "DELETE" });
                  setKeyStatus(null);
                  setNewKey(null);
                } finally {
                  setKeyBusy(false);
                }
              }}
              className="lm-btn-secondary h-7 px-2.5 text-[11px]"
            >
              撤销
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-[11.5px] text-faint">退出后需要重新输入账号密码。</p>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/auth", { method: "DELETE" });
            window.location.href = "/login";
          }}
          className="lm-btn-secondary h-8 shrink-0 gap-1.5 px-3 text-[12px]"
        >
          <Logout size={14} />
          退出登录
        </button>
      </div>
    </div>
  );
}
