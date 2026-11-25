"use client";

import { useState } from "react";

export function ShareUnlock({ token }: { token: string }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/share/${token}/unlock`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "密钥不正确");
      window.location.reload();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-[380px] rounded-[var(--lm-radius-card)] border border-line bg-bg p-6 text-center shadow-sm"
      >
        <h1 className="text-[18px] font-semibold">这篇分享需要密钥</h1>
        <p className="mt-1 text-[12.5px] text-faint">
          输入分享者提供的访问密钥后继续阅读。
        </p>
        <input
          autoFocus
          type="password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder="访问密钥"
          className="lm-field mt-5 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
        />
        {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}
        <button
          type="submit"
          disabled={busy || !key}
          className="mt-4 h-10 w-full rounded-md bg-ink text-[13px] font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "验证中…" : "解锁阅读"}
        </button>
      </form>
    </main>
  );
}
