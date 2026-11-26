"use client";

import { Check } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
  className?: string;
}) {
  const active = checked || indeterminate;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        "flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors",
        active
          ? "border-accent bg-accent text-white"
          : "border-line-strong text-transparent hover:border-accent",
        className,
      )}
    >
      {indeterminate ? (
        <span className="h-[1.5px] w-[7px] rounded-full bg-white" />
      ) : (
        <Check size={11} />
      )}
    </button>
  );
}
