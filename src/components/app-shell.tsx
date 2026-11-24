"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/sidebar";
import { Menu as MenuIcon } from "@/components/ui/icons";
import { CommandPalette } from "@/components/command-palette";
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas">
      <div className="hidden md:flex">
        <Sidebar
          pages={pages}
          dbPath={dbPath}
          onOpenPalette={() => setPaletteOpen(true)}
        />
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
