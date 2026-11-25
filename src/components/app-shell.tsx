"use client";

import { useEffect, useRef, useState } from "react";
import { Sidebar } from "@/components/sidebar";
import {
  ChevronLeft,
  ChevronRight,
  Menu as MenuIcon,
} from "@/components/ui/icons";
import { CommandPalette } from "@/components/command-palette";
import { cn } from "@/lib/utils";
import type { Page } from "@/lib/types";

export function AppShell({
  pages,
  dbPath,
  children,
}: {
  pages: Page[];
  dbPath: string;
  children: React.ReactNode;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(258);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const resizing = useRef(false);

  useEffect(() => {
    const storedWidth = Number(localStorage.getItem("shiguang:sidebar-width"));
    if (storedWidth >= 220 && storedWidth <= 380) {
      setSidebarWidth(storedWidth);
    }
    setSidebarHidden(localStorage.getItem("shiguang:sidebar-hidden") === "1");
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem("shiguang:sidebar-width", String(sidebarWidth));
    localStorage.setItem(
      "shiguang:sidebar-hidden",
      sidebarHidden ? "1" : "0",
    );
  }, [ready, sidebarWidth, sidebarHidden]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        setSidebarHidden((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function beginResize(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    resizing.current = true;
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const onMove = (move: PointerEvent) => {
      if (!resizing.current) return;
      const next = Math.min(
        380,
        Math.max(220, startWidth + move.clientX - startX),
      );
      setSidebarWidth(next);
    };
    const onUp = () => {
      resizing.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas">
      <div
        className={cn(
          "relative hidden shrink-0 md:flex",
          sidebarHidden ? "overflow-hidden" : "overflow-visible",
        )}
        style={{
          width: sidebarHidden ? 0 : sidebarWidth,
          visibility: sidebarHidden ? "hidden" : undefined,
        }}
      >
        <Sidebar
          pages={pages}
          dbPath={dbPath}
          width={sidebarWidth}
          onOpenPalette={() => setPaletteOpen(true)}
        />
        {!sidebarHidden && (
          <>
            <div
              className="sidebar-resizer"
              role="separator"
              aria-orientation="vertical"
              aria-label="调整侧边栏宽度"
              onPointerDown={beginResize}
            />
            <button
              type="button"
              className="sidebar-edge-tab sidebar-edge-tab-collapse hidden md:flex"
              onClick={() => setSidebarHidden(true)}
              aria-label="隐藏侧边栏"
              title="隐藏侧边栏（Ctrl+\\）"
            >
              <ChevronLeft size={13} />
            </button>
          </>
        )}
      </div>

      {mobileNav && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setMobileNav(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[268px] animate-fade">
            <Sidebar
              pages={pages}
              dbPath={dbPath}
              onOpenPalette={() => {
                setMobileNav(false);
                setPaletteOpen(true);
              }}
              onNavigate={() => setMobileNav(false)}
            />
          </div>
        </div>
      )}

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {sidebarHidden && (
          <button
            type="button"
            className="sidebar-edge-tab sidebar-edge-tab-expand hidden md:flex"
            onClick={() => setSidebarHidden(false)}
            aria-label="显示侧边栏"
            title="显示侧边栏（Ctrl+\\）"
          >
            <ChevronRight size={13} />
          </button>
        )}
        <div className="flex items-center gap-2 border-b border-line px-3 py-2 md:hidden">
          <button
            className="ghost-btn"
            onClick={() => setMobileNav(true)}
            aria-label="打开导航"
          >
            <MenuIcon size={18} />
          </button>
          <span className="text-sm font-medium">拾光</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
    </div>
  );
}
