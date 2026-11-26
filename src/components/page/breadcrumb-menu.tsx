"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PageIcon } from "@/components/page-icon";
import { Check, ChevronRight } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { Page } from "@/lib/types";

export function BreadcrumbMenu({
  parent,
  pages,
  activeId,
  onNavigate,
}: {
  parent: Page;
  pages: Page[];
  activeId: string;
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function show() {
    if (timer.current) clearTimeout(timer.current);
    setOpen(true);
  }

  function later() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 140);
  }

  const children = pages
    .filter((page) => page.parentId === parent.id)
    .sort(
      (a, b) =>
        a.position.localeCompare(b.position) ||
        a.createdAt.localeCompare(b.createdAt),
    );

  return (
    <span
      className="relative flex shrink-0 items-center"
      onMouseEnter={show}
      onMouseLeave={later}
    >
      <button
        type="button"
        className={cn(
          "flex h-5 w-5 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink",
          open && "bg-hover text-ink",
        )}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${parent.title.trim() || "未命名"} 下的同级页面`}
        onFocus={show}
        onBlur={later}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronRight size={11} />
      </button>

      {open && (
        <div
          className="lm-popover absolute left-0 top-full z-50 mt-1 w-[248px]"
          role="menu"
          onMouseEnter={show}
          onMouseLeave={later}
        >
          <p className="lm-popover-heading max-w-full truncate">
            {parent.title.trim() || "未命名"}
          </p>
          <div className="max-h-[260px] overflow-y-auto">
            {children.length === 0 && (
              <p className="px-2 py-3 text-[12px] text-faint">
                这里还没有其他页面
              </p>
            )}
            {children.map((child) => {
              const active = child.id === activeId;
              return (
                <Link
                  key={child.id}
                  href={`/p/${child.id}`}
                  role="menuitem"
                  className={cn("lm-popover-item", active && "is-active")}
                  onClick={() => {
                    setOpen(false);
                    onNavigate?.();
                  }}
                >
                  <span className="lm-popover-icon">
                    <PageIcon icon={child.icon} size={16} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {child.title.trim() || "未命名"}
                  </span>
                  {active && <Check size={13} className="text-accent" />}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </span>
  );
}
