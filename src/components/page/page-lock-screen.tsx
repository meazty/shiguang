"use client";

import Link from "next/link";
import { useState } from "react";
import { PageIcon } from "@/components/page-icon";
import { Lock } from "@/components/ui/icons";

export function PageLockScreen({
  pageId,
  title,
  icon,
  hint,
}: {
  pageId: string;
  title: string;
  icon: string | null;
  hint: string | null;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [code, setCode] = useState("");

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    if ((!recovering && !password) || (recovering && !code) || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/pages/${pageId}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          recovering
            ? { action: "recover", code }
            : { action: "unlock", password },
        ),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "解锁失败");
      window.location.reload();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-[74vh] items-center justify-center px-6 py-12">
      <div className="w-full max-w-[360px] text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface/70 text-muted shadow-[0_1px_2px_rgba(15,15,15,0.04)]">
          <Lock size={21} />
        </div>
        <div className="mt-5 flex items-center justify-center gap-2">
          {icon && <PageIcon icon={icon} size={20} />}
          <h1 className="max-w-[280px] truncate text-[18px] font-semibold">
            {title.trim() || "未命名"}
          </h1>
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-faint">
          这个页面已锁定，输入密码后查看。
        </p>

        <form onSubmit={unlock} className="mt-6 text-left">
          <label className="mb-1.5 block text-[11.5px] text-faint">
            {recovering ? "页面恢复码" : "页面密码"}
          </label>
          <input
            autoFocus
            type={recovering ? "text" : "password"}
            value={recovering ? code : password}
            onChange={(event) =>
              recovering
                ? setCode(event.target.value)
                : setPassword(event.target.value)
            }
            placeholder={
              recovering ? "ABCD-EFGH-IJKL" : "输入密码"
            }
            className="lm-field h-9 w-full px-3 text-[13px] outline-none"
          />
          {!recovering && hint && (
            <p className="mt-2 text-[11.5px] text-faint">提示：{hint}</p>
          )}
          {error && <p className="mt-2 text-[11.5px] text-danger">{error}</p>}
          <button
            type="submit"
            disabled={recovering ? !code || busy : !password || busy}
            className="mt-4 h-9 w-full rounded-[var(--lm-radius-control)] bg-accent text-[13px] font-medium lm-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy
              ? "验证中…"
              : recovering
                ? "用恢复码解锁"
                : "解锁页面"}
          </button>
          <button
            type="button"
            onClick={() => {
              setRecovering((value) => !value);
              setError(null);
            }}
            className="mt-3 block w-full text-center text-[11.5px] text-faint transition-colors hover:text-ink"
          >
            {recovering ? "改用密码解锁" : "忘记密码？使用恢复码"}
          </button>
        </form>

        <Link
          href="/"
          className="mt-5 inline-block text-[11.5px] text-faint transition-colors hover:text-ink"
        >
          返回首页
        </Link>
      </div>
    </main>
  );
}
