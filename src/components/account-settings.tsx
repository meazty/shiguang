"use client";

import { useCallback, useEffect, useState } from "react";

type Session = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string;
  ip: string;
  current: boolean;
};

export function AccountSettings() {
  const [enabled, setEnabled] = useState(false);
  const [authenticated, setAuthenticated] = useState(true);
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);

  const loadSessions = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/sessions");
      if (!response.ok) return;
      const data = (await response.json()) as { sessions?: Session[] };
      setSessions(data.sessions ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function revokeSession(id: string) {
    await fetch("/api/auth/sessions", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadSessions();
  }

  async function revokeOthers() {
    await fetch("/api/auth/sessions", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ others: true }),
    });
    await loadSessions();
    setMessage("已退出其他设备");
  }

  useEffect(() => {
    fetch("/api/auth")
      .then((response) => response.json())
      .then((data) => {
        setEnabled(Boolean(data.enabled));
        setAuthenticated(Boolean(data.authenticated));
      })
      .catch(() => setMessage("读取账号状态失败"));
  }, []);

  async function enable() {
    if (key.length < 6) {
      setMessage("密钥至少 6 位");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: true, key }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "设置失败");
      setEnabled(true);
      setAuthenticated(true);
      setKey("");
      setMessage("已启用访问密钥，下次打开需要登录");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const response = await fetch("/api/auth", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      });
      if (!response.ok) throw new Error("关闭失败");
      setEnabled(false);
      setMessage("已关闭访问保护");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/auth", { method: "DELETE" });
    window.location.href = "/login";
  }

  return (
    <div className="space-y-4 pt-4">
      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[13.5px] font-medium text-ink">访问密钥</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-faint">
              开启后，打开应用与调用接口都需要先输入密钥；分享链接不受影响。
            </p>
          </div>
          <span
            className={
              enabled
                ? "shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] text-accent"
                : "shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] text-faint"
            }
          >
            {enabled ? (authenticated ? "已启用" : "需要登录") : "未启用"}
          </span>
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-line pt-4">
          <input
            type="password"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder={enabled ? "输入新密钥以更新" : "设置一个至少 6 位的密钥"}
            className="lm-field h-8 flex-1 px-2.5 text-[12.5px] outline-none placeholder:text-faint"
          />
          <button
            type="button"
            onClick={enable}
            disabled={busy || !key}
            className="h-8 rounded-md bg-ink px-3 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {enabled ? "更新密钥" : "启用保护"}
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          {enabled && (
            <>
              <button
                type="button"
                onClick={logout}
                className="h-8 rounded-md border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                退出登录
              </button>
              <button
                type="button"
                onClick={disable}
                disabled={busy}
                className="h-8 rounded-md px-3 text-[12.5px] text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
              >
                关闭保护
              </button>
            </>
          )}
          {message && (
            <span className="min-w-0 truncate text-[11.5px] text-faint" title={message}>
              {message}
            </span>
          )}
        </div>
      </div>

      {enabled && sessions.length > 0 && (
        <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-ink">登录设备</p>
              <p className="mt-0.5 text-[11.5px] text-faint">
                每个登录 Cookie 对应一台设备
              </p>
            </div>
            {sessions.some((session) => !session.current) && (
              <button
                type="button"
                onClick={() => void revokeOthers()}
                className="shrink-0 rounded-[var(--lm-radius-control)] border border-line px-2 py-1 text-[11px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                退出其他设备
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-col gap-1">
            {sessions.slice(0, 6).map((session) => (
              <div
                key={session.id}
                className="flex items-center justify-between gap-3 border-t border-line py-2 text-[11.5px] first:border-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-ink">
                    {session.userAgent.includes("Edg/")
                      ? "Edge"
                      : session.userAgent.includes("Chrome/")
                        ? "Chrome"
                        : session.userAgent.includes("Firefox/")
                          ? "Firefox"
                          : session.userAgent.includes("Safari/")
                            ? "Safari"
                            : "浏览器"}
                    {session.current ? " · 当前设备" : ""}
                  </p>
                  <p className="truncate text-[10.5px] text-faint">
                    {session.ip || "本地"} ·{" "}
                    {new Date(session.lastSeenAt).toLocaleString("zh-CN", {
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                {!session.current && (
                  <button
                    type="button"
                    onClick={() => void revokeSession(session.id)}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-danger transition-colors hover:bg-danger/10"
                  >
                    退出
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-faint">
        密钥以 scrypt 哈希保存在本机数据库；登录状态使用签名 Cookie，有效期 30 天。
        放到公网时建议同时开启 HTTPS。
      </p>
    </div>
  );
}
