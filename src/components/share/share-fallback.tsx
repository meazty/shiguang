"use client";

import Link from "next/link";
import { useShareWidthClass } from "@/components/share/share-width";
import { cn } from "@/lib/utils";

export function ShareFallback({
  title,
  description,
  eyebrow = "拾光 · 分享页面",
}: {
  title: string;
  description: string;
  eyebrow?: string;
}) {
  const widthClass = useShareWidthClass();
  return (
    <main className="min-h-dvh bg-canvas">
      <div
        className={cn(
          "mx-auto w-full px-6 pb-16 pt-10 md:px-10",
          widthClass,
        )}
      >
        <p className="mb-5 text-[11px] uppercase tracking-[0.16em] text-faint">
          {eyebrow}
        </p>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em] text-ink">
          {title}
        </h1>
        <p className="mt-4 max-w-[560px] text-[14px] leading-relaxed text-muted">
          {description}
        </p>
        <div className="mt-8">
          <Link
            href="/"
            className="lm-btn-accent h-8 rounded-[var(--lm-radius-control)] px-4 text-[12.5px] font-medium"
          >
            返回首页
          </Link>
        </div>
      </div>
    </main>
  );
}
