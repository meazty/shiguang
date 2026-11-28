"use client";

import { useEffect, useState } from "react";
import { Copy, Logout } from "@/components/ui/icons";
import QRCode from "qrcode";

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
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [totpQr, setTotpQr] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpPassword, setTotpPassword] = useState("");
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpError, setTotpError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [recoveryRemaining, setRecoveryRemaining] = useState(0);

  useEffect(() => {
    fetch("/api/account/access-key")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { key?: { hint: string; createdAt: string; lastUsedAt: string | null } | null } | null) =>
        setKeyStatus(data?.key ?? null),
      )
      .catch(() => undefined);
    fetch("/api/account/totp")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { enabled?: boolean; recoveryCodes?: number } | null) => {
        setTotpEnabled(Boolean(data?.enabled));
        setRecoveryRemaining(data?.recoveryCodes ?? 0);
      })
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

      <div className="space-y-2 border-t border-line pt-3">
        <p className="text-[12px] font-medium text-ink">两步验证</p>
        {totpEnabled ? (
          <>
            <p className="text-[11.5px] text-accent">已开启，登录时需要输入验证码。</p>
            {recoveryCodes.length > 0 ? (
              <div className="rounded border border-line p-2">
                <p className="text-[10.5px] text-faint">
                  恢复码只显示一次，请立即保存。
                </p>
                <div className="mt-1 grid grid-cols-2 gap-1 font-mono text-[10.5px] text-ink">
                  {recoveryCodes.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(recoveryCodes.join("\n"));
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1500);
                  }}
                  className="lm-btn-secondary mt-2 h-7 px-2 text-[10.5px]"
                >
                  {copied ? "已复制" : "复制全部"}
                </button>
              </div>
            ) : (
              <p className="text-[10.5px] text-faint">
                剩余恢复码 {recoveryRemaining} 个
              </p>
            )}
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={totpPassword}
                onChange={(event) => setTotpPassword(event.target.value)}
                placeholder="输入当前密码以关闭"
                className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[11.5px] outline-none"
              />
              <button
                type="button"
                disabled={totpBusy || !totpPassword}
                onClick={async () => {
                  setTotpBusy(true);
                  setTotpError(null);
                  try {
                    const response = await fetch("/api/account/totp", {
                      method: "DELETE",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ password: totpPassword }),
                    });
                    const data = (await response.json()) as { error?: string };
                    if (!response.ok) throw new Error(data.error ?? "关闭失败");
                    setTotpEnabled(false);
                    setTotpPassword("");
                  } catch (cause) {
                    setTotpError((cause as Error).message);
                  } finally {
                    setTotpBusy(false);
                  }
                }}
                className="lm-btn-secondary h-8 shrink-0 px-2.5 text-[11px]"
              >
                关闭
              </button>
            </div>
          </>
        ) : totpSetup ? (
          <>
            <p className="text-[11.5px] leading-relaxed text-faint">
              在验证器中添加以下密钥，然后输入 6 位验证码完成开启。
            </p>
            {totpQr && (
              <img
                src={totpQr}
                alt="两步验证二维码"
                className="h-[160px] w-[160px] rounded border border-line bg-white p-1"
              />
            )}
            <code className="block select-all break-all rounded border border-line bg-surface px-2 py-1.5 font-mono text-[11px]">
              {totpSetup.secret}
            </code>
            <div className="flex items-center gap-2">
              <input
                inputMode="numeric"
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value)}
                placeholder="6 位验证码"
                className="lm-field h-8 min-w-0 flex-1 px-2.5 text-center font-mono text-[12px] tracking-[0.2em] outline-none"
              />
              <button
                type="button"
                disabled={totpBusy || totpCode.length !== 6}
                onClick={async () => {
                  setTotpBusy(true);
                  setTotpError(null);
                  try {
                    const response = await fetch("/api/account/totp", {
                      method: "PUT",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ code: totpCode }),
                    });
                    const data = (await response.json()) as {
                      error?: string;
                      recoveryCodes?: string[];
                    };
                    if (!response.ok) throw new Error(data.error ?? "验证失败");
                    setTotpEnabled(true);
                    setTotpSetup(null);
                    setTotpQr(null);
                    setTotpCode("");
                    setRecoveryCodes(data.recoveryCodes ?? []);
                    setRecoveryRemaining(data.recoveryCodes?.length ?? 0);
                  } catch (cause) {
                    setTotpError((cause as Error).message);
                  } finally {
                    setTotpBusy(false);
                  }
                }}
                className="lm-btn-accent h-8 shrink-0 px-2.5 text-[11px]"
              >
                启用
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            disabled={totpBusy}
            onClick={async () => {
              setTotpBusy(true);
              setTotpError(null);
              try {
                const response = await fetch("/api/account/totp", {
                  method: "POST",
                });
                const data = (await response.json()) as {
                  secret?: string;
                  uri?: string;
                  error?: string;
                };
                if (!response.ok || !data.secret) {
                  throw new Error(data.error ?? "生成失败");
                }
                setTotpSetup({ secret: data.secret, uri: data.uri ?? "" });
                if (data.uri) {
                  setTotpQr(
                    await QRCode.toDataURL(data.uri, {
                      margin: 1,
                      width: 200,
                      color: { dark: "#1f1f1f", light: "#ffffff" },
                    }),
                  );
                }
              } catch (cause) {
                setTotpError((cause as Error).message);
              } finally {
                setTotpBusy(false);
              }
            }}
            className="lm-btn-secondary h-8 px-2.5 text-[11px]"
          >
            开启两步验证
          </button>
        )}
        {totpError && <p className="text-[11px] text-danger">{totpError}</p>}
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
