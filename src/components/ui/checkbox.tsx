"use client";

import { cn } from "@/lib/utils";

export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  className,
  disabled = false,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const active = checked || indeterminate;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative flex h-4 w-4 shrink-0 items-center justify-center border-[1.5px] border-line-strong transition-colors",
        "hover:border-accent focus-visible:border-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20",
        active && "border-accent bg-accent lm-on-accent",
        !active && "bg-transparent",
        disabled && "cursor-not-allowed opacity-45",
        className,
      )}
      style={{ borderRadius: "calc(var(--lm-radius-control) * 0.5)" }}
    >
      {indeterminate ? (
        <span className="h-[1.5px] w-[7px] rounded-full bg-current" />
      ) : (
        <span
          className={cn(
            "h-[9px] w-[5px] -translate-y-px rotate-45 border-b-2 border-r-2",
            active ? "border-current" : "border-transparent",
          )}
        />
      )}
    </button>
  );
}
