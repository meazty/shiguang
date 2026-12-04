"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string; icon?: ReactNode };

const SELECT_SIZES = {
  xs: { trigger: "h-6 px-1.5 text-[11px]", chevron: 11 },
  sm: { trigger: "h-7 px-2 text-[12px]", chevron: 12 },
  md: { trigger: "h-8 px-2.5 text-[13px]", chevron: 13 },
} as const;

export function Select({
  value,
  options,
  onChange,
  align = "right",
  width = 160,
  size = "md",
  disabled = false,
  fullWidth = false,
  className,
  ariaLabel,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  align?: "left" | "right";
  width?: number;
  size?: keyof typeof SELECT_SIZES;
  disabled?: boolean;
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.value === value);

  const optionElements = () =>
    Array.from(
      popoverRef.current?.querySelectorAll<HTMLButtonElement>(
        "[data-select-option]",
      ) ?? [],
    );

  useEffect(() => {
    if (!open) return;
    const items = optionElements();
    const active =
      items.find((item) => item.dataset.value === value) ?? items[0];
    active?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const openMenu = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 4;
    const estimate = Math.min(280, options.length * 34 + 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const vertical =
      spaceBelow < estimate && spaceAbove > spaceBelow
        ? { bottom: window.innerHeight - rect.top + gap }
        : { top: rect.bottom + gap };
    const horizontal =
      align === "right"
        ? { right: Math.max(8, window.innerWidth - rect.right) }
        : { left: Math.max(8, Math.min(rect.left, window.innerWidth - 8)) };
    setPosition({ ...vertical, ...horizontal });
    setOpen(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    const items = optionElements();
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: number | null = null;
    if (event.key === "ArrowDown") next = (index + 1) % items.length;
    else if (event.key === "ArrowUp") next = (index - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    if (next === null) return;
    event.preventDefault();
    (items[next] ?? items[0]).focus();
  };

  return (
    <div
      className={cn("relative", className)}
      onKeyDown={(event) => {
        // The popover lives in a portal but still bubbles through this React
        // subtree; let its own handler deal with keys to avoid moving twice.
        if (popoverRef.current?.contains(event.target as Node)) return;
        handleKeyDown(event);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) openMenu();
          }
        }}
        className={cn(
          "lm-field flex items-center justify-between gap-2 rounded-md text-ink",
          SELECT_SIZES[size].trigger,
          fullWidth && "w-full",
          disabled && "cursor-not-allowed opacity-45",
          open && "is-open",
        )}
        style={fullWidth ? undefined : { minWidth: width }}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{current?.label ?? value}</span>
          {current?.icon && (
            <span className="shrink-0 text-accent">{current.icon}</span>
          )}
        </span>
        <ChevronDown
          size={SELECT_SIZES[size].chevron}
          className="shrink-0 text-faint"
        />
      </button>

      {open &&
        position &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[60]"
              onClick={() => setOpen(false)}
            />
            <div
              ref={popoverRef}
              role="listbox"
              aria-label={ariaLabel}
              onKeyDown={handleKeyDown}
              className="lm-popover is-compact max-h-[min(70vh,420px)] w-max overflow-y-auto"
              style={{ position: "fixed", zIndex: 61, ...position }}
            >
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                data-select-option=""
                data-value={option.value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="lm-popover-item focus-visible:bg-hover focus-visible:outline-none"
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
          </>,
          document.body,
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
