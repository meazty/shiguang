"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string; icon?: ReactNode };

export function Select({
  value,
  options,
  onChange,
  align = "right",
  width = 160,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  align?: "left" | "right";
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "lm-field flex h-8 items-center justify-between gap-2 rounded-md px-2.5 text-[13px] text-ink",
          open && "is-open",
        )}
        style={{ minWidth: width }}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{current?.label ?? value}</span>
          {current?.icon && (
            <span className="shrink-0 text-accent">{current.icon}</span>
          )}
        </span>
        <ChevronDown size={13} className="shrink-0 text-faint" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className={cn(
              "lm-popover is-compact absolute top-9 z-50 w-max",
              align === "right" ? "right-0" : "left-0",
            )}
          >
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className="lm-popover-item"
              >
                <Check
                  size={14}
                  className={cn(
                    "shrink-0 text-ink",
                    option.value === value ? "opacity-100" : "opacity-0",
                  )}
                />
                <span className="whitespace-nowrap">{option.label}</span>
                {option.icon && (
                  <span className="ml-auto pl-3 text-accent">{option.icon}</span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150",
        checked ? "bg-accent" : "bg-[#dcdbd8] dark:bg-[#4a4a48]",
      )}
    >
      <span
        className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.28)] transition-transform duration-150"
        style={{ transform: `translateX(${checked ? 18 : 2}px)` }}
      />
    </button>
  );
}
