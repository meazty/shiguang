"use client";

import { useEffect, useState } from "react";

export function AccountSettings() {
  const [enabled, setEnabled] = useState(false);
  const [authenticated, setAuthenticated] = useState(true);
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

      <p className="text-[11px] leading-relaxed text-faint">
        密钥以 scrypt 哈希保存在本机数据库；登录状态使用签名 Cookie，有效期 30 天。
        放到公网时建议同时开启 HTTPS。
      </p>
    </div>
  );
}
