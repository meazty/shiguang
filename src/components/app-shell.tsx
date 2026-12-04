"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Menu as MenuIcon,
} from "@/components/ui/icons";
import { CommandPalette } from "@/components/command-palette";
import { QuickCapture } from "@/components/quick-capture";
import { preloadPageView } from "@/components/page/page-client";
import { flushOfflineDrafts } from "@/lib/offline-drafts";
import { flushOfflineAssets } from "@/lib/offline-assets";
import { flushOfflineOutbox } from "@/lib/offline-outbox";
import { AppBackground } from "@/components/app-background";
import { SidebarVisibilityContext } from "@/components/sidebar-visibility";
import { SidebarToggleButton } from "@/components/sidebar-toggle-button";
import { AutoSync } from "@/components/auto-sync";
import { DeletionBanner } from "@/components/deletion-banner";
import { LocalPageEditor } from "@/components/local-page-editor";
import { flushLocalPages, restoreLocalPage } from "@/lib/local-pages";
import { syncOfflineIndex } from "@/lib/offline-search";
import { ConfirmProvider } from "@/components/ui/confirm";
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
  const [captureOpen, setCaptureOpen] = useState(false);
  const [localPageId, setLocalPageId] = useState<string | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(258);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const router = useRouter();
  const toggleSidebar = useCallback(
    () => setSidebarHidden((value) => !value),
    [],
  );

  useEffect(() => {
    const sync = () => void syncOfflineIndex();
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, []);

  useEffect(() => {
    // Fetch the editor chunk while the app is idle so opening a page is instant.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => preloadPageView(), {
        timeout: 3000,
      });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(preloadPageView, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const update = () => {
      const inset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      root.style.setProperty("--keyboard-inset", `${Math.round(inset)}px`);
      root.dataset.keyboard = inset > 120 ? "1" : "0";
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.style.removeProperty("--keyboard-inset");
      delete root.dataset.keyboard;
    };
  }, []);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (id) setLocalPageId(id);
    };
    window.addEventListener("shiguang:open-local-page", onOpen);
    return () => window.removeEventListener("shiguang:open-local-page", onOpen);
  }, []);

  useEffect(() => {
    if (localPageId) return;
    if (window.location.pathname.startsWith("/local/")) return;
    const restored = restoreLocalPage();
    if (restored) {
      setLocalPageId(restored);
      return;
    }
    const flush = () => {
      void flushLocalPages().then((count) => {
        if (count > 0) router.refresh();
      });
    };
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [localPageId, router]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "shiguang:flush-outbox") return;
      void flushOfflineDrafts();
      void flushOfflineAssets();
      void flushOfflineOutbox().then((result) => {
        if (result.inbox + result.pages > 0) router.refresh();
      });
      if (!localPageId) {
        void flushLocalPages().then((count) => {
          if (count > 0) router.refresh();
        });
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [localPageId, router]);

  useEffect(() => {
    const sync = () => {
      void flushOfflineDrafts();
      void flushOfflineAssets();
      void flushOfflineOutbox().then((result) => {
        if (result.inbox + result.pages > 0) router.refresh();
      });
    };
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [router]);
  const [ready, setReady] = useState(false);
  const resizing = useRef(false);
  const openPalette = useCallback(() => setPaletteOpen(true), []);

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
        if (e.shiftKey) setCaptureOpen(true);
        else setPaletteOpen((v) => !v);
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
    document.documentElement.dataset.sidebarResizing = "1";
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
      delete document.documentElement.dataset.sidebarResizing;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <ConfirmProvider>
      <SidebarVisibilityContext.Provider
        value={{ hidden: sidebarHidden, toggle: toggleSidebar }}
      >
      <DeletionBanner />
      <div className="app-root relative flex h-dvh overflow-hidden bg-canvas">
      <AppBackground />
      <div
        className="sidebar-shell relative hidden shrink-0 overflow-hidden md:flex"
        aria-hidden={sidebarHidden}
        inert={sidebarHidden ? true : undefined}
        style={{ width: sidebarHidden ? 0 : sidebarWidth }}
      >
        <Sidebar
          pages={pages}
          dbPath={dbPath}
          width={sidebarWidth}
          onOpenPalette={openPalette}
        />
        {!sidebarHidden && (
          <div
            className="sidebar-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="调整侧边栏宽度"
            onPointerDown={beginResize}
          />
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

      <main className="app-main relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <SidebarToggleButton className="app-sidebar-toggle absolute left-2.5 top-1.5 z-30 hidden md:flex" />
        <div className="app-mobile-bar flex items-center gap-2 border-b border-line px-3 py-2 md:hidden">
          <button
            className="ghost-btn"
            onClick={() => setMobileNav(true)}
            aria-label="打开导航"
          >
            <MenuIcon size={18} />
          </button>
          <span className="text-sm font-medium">拾光</span>
          <button
            className="ghost-btn ml-auto"
            onClick={() => setCaptureOpen(true)}
            aria-label="快速收集"
            title="快速收集"
          >
            <Archive size={18} />
          </button>
        </div>
        <div className="app-content min-h-0 flex-1 overflow-y-auto">{children}</div>
      </main>

      <AutoSync />

      {localPageId && (
        <LocalPageEditor
          pageId={localPageId}
          onClose={() => setLocalPageId(null)}
          onMigrated={() => setLocalPageId(null)}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
      <QuickCapture
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
      />
      </div>
      </SidebarVisibilityContext.Provider>
    </ConfirmProvider>
  );
}
