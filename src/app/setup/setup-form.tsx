"use client";

import { useState } from "react";

export function SetupForm() {
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function install() {
    setError(null);
    setMessage(null);
    if (password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/setup/install", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider: "sqlite",
          username,
          displayName,
          password,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "初始化失败");
        return;
      }
      setMessage("初始化完成，正在前往登录…");
      setTimeout(() => {
        window.location.href = "/login?next=%2F";
      }, 700);
    } catch {
      setError("网络错误，请重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-sm font-medium">创建管理员</h2>
      <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
        数据保存在应用数据目录，默认使用 SQLite。完成后使用该账号登录。
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-[var(--muted)]">
          用户名
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            className="mt-1 h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </label>
        <label className="text-xs text-[var(--muted)]">
          显示名称
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="可选"
            className="mt-1 h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </label>
        <label className="text-xs text-[var(--muted)]">
          密码
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            className="mt-1 h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </label>
        <label className="text-xs text-[var(--muted)]">
          确认密码
          <input
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            className="mt-1 h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </label>
      </div>

      <button
        type="button"
        onClick={() => void install()}
        disabled={busy || !username.trim() || password.length < 6}
        className="lm-btn-accent mt-4 h-9 rounded-xl px-4 text-xs font-medium disabled:opacity-40"
      >
        {busy ? "初始化中…" : "完成安装"}
      </button>

      {message ? (
        <p className="mt-3 text-xs text-emerald-600">{message}</p>
      ) : null}
      {error ? <p className="mt-3 text-xs text-rose-600">{error}</p> : null}
    </section>
  );
}
