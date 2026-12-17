"use client";

import { Lock } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function ProBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[18px] shrink-0 items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-1.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-amber-600 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-400",
        className,
      )}
    >
      <Lock size={9} />
      PRO
    </span>
  );
}
