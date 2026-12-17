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

function browserLabel(userAgent: string): string {
  if (userAgent.includes("Edg/")) return "Edge";
  if (userAgent.includes("Chrome/")) return "Chrome";
  if (userAgent.includes("Firefox/")) return "Firefox";
  if (userAgent.includes("Safari/")) return "Safari";
  return "浏览器";
}

export function AccountSettings() {
  const [message, setMessage] = useState<string | null>(null);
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

  return (
    <div className="space-y-3 pt-4">
      <div className="rounded-[var(--lm-radius-card)] border border-line px-3 py-1">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <div>
            <p className="text-[12px] font-medium text-ink">登录设备</p>
            <p className="mt-0.5 text-[11px] text-faint">
              每个登录 Cookie 对应一台设备
            </p>
          </div>
          {sessions.some((session) => !session.current) && (
            <button
              type="button"
              onClick={() => void revokeOthers()}
              className="lm-btn-secondary h-8 shrink-0 px-3 text-[11.5px]"
            >
              退出其他设备
            </button>
          )}
        </div>
        {sessions.length === 0 ? (
          <p className="border-t border-line py-3 text-[11.5px] text-faint">
            暂无登录设备记录。
          </p>
        ) : (
          <div className="flex flex-col">
            {sessions.slice(0, 10).map((session) => (
              <div
                key={session.id}
                className="flex items-center justify-between gap-3 border-t border-line py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[12px] text-ink">
                    <span className="truncate">
                      {browserLabel(session.userAgent)}
                    </span>
                    {session.current && (
                      <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-accent/10 px-2 text-[10.5px] font-medium text-accent">
                        当前设备
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 truncate text-[10.5px] text-faint">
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
                    className="h-7 shrink-0 rounded px-2 text-[11px] text-danger transition-colors hover:bg-danger/10"
                  >
                    退出
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {message && <p className="text-[11px] text-accent">{message}</p>}
      <p className="text-[11px] leading-relaxed text-faint">
        登录状态使用签名 Cookie，有效期 30 天。放到公网时建议同时开启 HTTPS。
      </p>
    </div>
  );
}
