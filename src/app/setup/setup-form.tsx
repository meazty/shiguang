"use client";

import { useState } from "react";

type Provider = "sqlite" | "postgres";

export function SetupForm() {
  const [provider, setProvider] = useState<Provider>("sqlite");
  const [databaseUrl, setDatabaseUrl] = useState("");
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
          provider,
          databaseUrl: provider === "postgres" ? databaseUrl : undefined,
          username,
          displayName,
          password,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        restartRequired?: boolean;
      };
      if (!response.ok) {
        setError(data.error ?? "初始化失败");
        return;
      }
      if (data.restartRequired) {
        setMessage("PostgreSQL 已初始化。请停止并重新启动拾光，然后登录。");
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
    <div className="mt-5">
      <p className="text-[11.5px] font-medium text-ink">数据存储</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {(
          [
            {
              value: "sqlite",
              title: "SQLite 本地",
              hint: "单文件，零配置",
            },
            {
              value: "postgres",
              title: "PostgreSQL",
              hint: "连接已有的 PostgreSQL 数据库",
            },
          ] as const
        ).map((item) => {
          const active = provider === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setProvider(item.value)}
              className={
                active
                  ? "rounded-[var(--lm-radius-control)] border border-accent bg-accent-soft px-3 py-2.5 text-left"
                  : "rounded-[var(--lm-radius-control)] border border-line bg-bg px-3 py-2.5 text-left transition-colors hover:bg-hover"
              }
            >
              <span
                className={
                  active
                    ? "flex items-center justify-between text-[12px] font-medium text-accent"
                    : "flex items-center justify-between text-[12px] font-medium text-ink"
                }
              >
                {item.title}
                <span
                  className={
                    active
                      ? "flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] text-white"
                      : "h-4 w-4 rounded-full border border-line"
                  }
                >
                  {active ? "✓" : ""}
                </span>
              </span>
              <span className="mt-1 block text-[10.5px] text-muted">
                {item.hint}
              </span>
            </button>
          );
        })}
      </div>

      {provider === "postgres" ? (
        <>
          <label className="mt-3 block text-[11.5px] text-muted">
            数据库连接串
            <input
              value={databaseUrl}
              onChange={(event) => setDatabaseUrl(event.target.value)}
              placeholder="postgres://user:pass@host:5432/shiguang"
              spellCheck={false}
              className="lm-field mt-1.5 h-9 w-full rounded-md px-3 text-[12.5px] text-ink outline-none"
            />
          </label>
          <p className="mt-2 text-[10.5px] leading-4 text-muted">
            笔记、数据表格、文件同步与备份都会存入该数据库。初始化会创建必要的数据表，请确认连接串指向正确的数据库。
          </p>
        </>
      ) : null}

      <div className="mt-4 border-t border-line pt-4">
        <p className="text-[11.5px] font-medium text-ink">管理员账号</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className="text-[11.5px] text-muted">
            用户名
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              className="lm-field mt-1.5 h-9 w-full rounded-md px-3 text-[12.5px] text-ink outline-none"
            />
          </label>
          <label className="text-[11.5px] text-muted">
            显示名称
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="可选"
              className="lm-field mt-1.5 h-9 w-full rounded-md px-3 text-[12.5px] text-ink outline-none"
            />
          </label>
          <label className="text-[11.5px] text-muted">
            密码
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              className="lm-field mt-1.5 h-9 w-full rounded-md px-3 text-[12.5px] text-ink outline-none"
            />
          </label>
          <label className="text-[11.5px] text-muted">
            确认密码
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              className="lm-field mt-1.5 h-9 w-full rounded-md px-3 text-[12.5px] text-ink outline-none"
            />
          </label>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void install()}
        disabled={
          busy ||
          !username.trim() ||
          password.length < 6 ||
          (provider === "postgres" && !databaseUrl.trim())
        }
        className="lm-btn-accent mt-4 h-10 w-full rounded-[var(--lm-radius-control)] text-[13px] font-medium disabled:opacity-40"
      >
        {busy ? "初始化中…" : "完成安装"}
      </button>

      {message ? (
        <p className="mt-3 text-[11.5px] leading-5 text-emerald-600">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-[11.5px] leading-5 text-rose-600">{error}</p>
      ) : null}
    </div>
  );
}
