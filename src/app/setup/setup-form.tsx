"use client";

import { useState } from "react";

type Provider = "sqlite" | "postgres";

export function SetupForm() {
  const [provider, setProvider] = useState<Provider>("sqlite");
  const [databaseUrl, setDatabaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/setup/config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider,
          databaseUrl: provider === "postgres" ? databaseUrl : undefined,
          pgEnabled: provider === "postgres",
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "保存失败");
        return;
      }
      setMessage("配置已保存，请重启服务后生效。");
    } catch {
      setError("网络错误，请重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <h2 className="text-sm font-medium">保存配置</h2>
      <p className="mt-1 text-xs text-[var(--muted)]">
        写入服务端数据目录的 install.json（权限 0600），重启后生效。
      </p>

      <div
        role="radiogroup"
        aria-label="数据库类型"
        className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1"
      >
        {(["sqlite", "postgres"] as const).map((value) => (
          <button
            key={value}
            role="radio"
            aria-checked={provider === value}
            type="button"
            onClick={() => setProvider(value)}
            className={`rounded-lg px-3 py-2 text-xs transition-colors ${
              provider === value
                ? "lm-btn-accent font-medium"
                : "text-[var(--muted)] hover:bg-[var(--surface)]"
            }`}
          >
            {value === "sqlite" ? "SQLite" : "PostgreSQL"}
          </button>
        ))}
      </div>

      {provider === "postgres" ? (
        <input
          value={databaseUrl}
          onChange={(event) => setDatabaseUrl(event.target.value)}
          placeholder="postgres://user:pass@host:5432/shiguang"
          className="mt-4 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs outline-none"
        />
      ) : null}

      <button
        type="button"
        onClick={() => void save()}
        disabled={busy || (provider === "postgres" && !databaseUrl.trim())}
        className="lm-btn-accent mt-4 h-9 rounded-xl px-4 text-xs font-medium disabled:opacity-40"
      >
        {busy ? "保存中…" : "保存并准备重启"}
      </button>

      {message ? (
        <p className="mt-3 text-xs text-emerald-600">{message}</p>
      ) : null}
      {error ? <p className="mt-3 text-xs text-rose-600">{error}</p> : null}
    </section>
  );
}
