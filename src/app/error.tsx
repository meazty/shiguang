"use client";

import { useEffect } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[420px] rounded-[var(--lm-radius-card)] border border-line bg-surface p-7 text-center">
        <p className="text-[11.5px] font-medium tracking-[0.18em] text-faint">
          出错了
        </p>
        <h1 className="mt-3 text-[19px] font-semibold tracking-tight text-ink">
          这一页没能打开
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-faint">
          发生了意外错误，你的数据不会丢失。可以重试，或返回首页重新进入。
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-[11px] text-faint">
            错误码 {error.digest}
          </p>
        )}
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="lm-btn-accent h-8 min-w-[104px] rounded-[var(--lm-radius-control)] px-3 text-[12.5px] font-medium"
          >
            重试
          </button>
          <a
            href="/"
            className="lm-btn-secondary h-8 min-w-[104px] rounded-[var(--lm-radius-control)] px-3 text-[12.5px]"
          >
            返回首页
          </a>
        </div>
      </div>
    </div>
  );
}
