"use client";

import { PanelLeftClose, PanelLeftOpen } from "@/components/ui/icons";
import { useSidebarVisibility } from "@/components/sidebar-visibility";
import { cn } from "@/lib/utils";

export function SidebarToggleButton({ className }: { className?: string }) {
  const { hidden, toggle } = useSidebarVisibility();
  const Icon = hidden ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={hidden ? "显示侧边栏" : "隐藏侧边栏"}
      aria-expanded={!hidden}
      title={hidden ? "显示侧边栏（Ctrl+\\）" : "隐藏侧边栏（Ctrl+\\）"}
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink",
        className,
      )}
    >
      <Icon size={18} />
    </button>
  );
}
