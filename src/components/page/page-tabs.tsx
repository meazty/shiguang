"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PageIcon } from "@/components/page-icon";
import { ArrowRight, Trash, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export type PageTab = { id: string; title: string; icon: string | null };

const STORAGE_KEY = "shiguang:page-tabs";
const MAX_TABS = 10;
const MENU_WIDTH = 176;
const MENU_HEIGHT = 168;

function readTabs(): PageTab[] {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "[]",
    ) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PageTab =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as PageTab).id === "string" &&
          typeof (item as PageTab).title === "string",
      )
      .map((item) => ({ id: item.id, title: item.title, icon: item.icon ?? null }))
      .slice(-MAX_TABS);
  } catch {
    return [];
  }
}

function saveTabs(tabs: PageTab[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
  } catch {
    /* storage full or unavailable */
  }
}

function upsertTab(list: PageTab[], tab: PageTab): PageTab[] {
  const index = list.findIndex((item) => item.id === tab.id);
  if (index >= 0) {
    const next = list.slice();
    next[index] = tab;
    return next;
  }
  return [...list, tab].slice(-MAX_TABS);
}

export function usePageTabs({
  pageId,
  title,
  icon,
}: {
  pageId: string;
  title: string;
  icon: string | null;
}) {
  const router = useRouter();
  const [tabs, setTabs] = useState<PageTab[]>([]);
  const label = title.trim() || "未命名";

  useEffect(() => {
    const next = upsertTab(readTabs(), { id: pageId, title: label, icon });
    saveTabs(next);
    setTabs(next);
    // Only when switching pages: label changes are debounced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = upsertTab(readTabs(), { id: pageId, title: label, icon });
      saveTabs(next);
      setTabs(next);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [pageId, label, icon]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setTabs(readTabs());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function removeTabs(ids: Set<string>) {
    const next = tabs.filter((tab) => !ids.has(tab.id));
    saveTabs(next);
    setTabs(next);
    if (!ids.has(pageId)) return;
    const currentIndex = tabs.findIndex((tab) => tab.id === pageId);
    const right = tabs
      .slice(currentIndex + 1)
      .find((tab) => !ids.has(tab.id));
    const left = tabs
      .slice(0, currentIndex)
      .reverse()
      .find((tab) => !ids.has(tab.id));
    const fallback = right ?? left ?? next[0];
    router.push(fallback ? `/p/${fallback.id}` : "/");
  }

  function closeTab(index: number) {
    const target = tabs[index];
    if (!target) return;
    removeTabs(new Set([target.id]));
  }

  function closeOthers(targetId: string) {
    removeTabs(
      new Set(tabs.filter((tab) => tab.id !== targetId).map((tab) => tab.id)),
    );
  }

  function closeRight(index: number) {
    removeTabs(new Set(tabs.slice(index + 1).map((tab) => tab.id)));
  }

  function closeAll() {
    removeTabs(new Set(tabs.map((tab) => tab.id)));
  }

  return { tabs, closeTab, closeOthers, closeRight, closeAll };
}

type MenuState = { index: number; x: number; y: number };

export function PageTabStrip({
  tabs,
  pageId,
  onClose,
  onCloseOthers,
  onCloseRight,
  onCloseAll,
}: {
  tabs: PageTab[];
  pageId: string;
  onClose: (index: number) => void;
  onCloseOthers: (id: string) => void;
  onCloseRight: (index: number) => void;
  onCloseAll: () => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);

  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pageId, tabs.length]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  if (tabs.length === 0) return null;

  function openMenu(event: React.MouseEvent, index: number) {
    event.preventDefault();
    setMenu({
      index,
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - MENU_WIDTH - 8)),
      y: Math.max(
        8,
        Math.min(event.clientY, window.innerHeight - MENU_HEIGHT - 8),
      ),
    });
  }

  const menuTab = menu ? tabs[menu.index] : undefined;

  return (
    <nav
      ref={navRef}
      aria-label="已打开的页面"
      className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab, index) => {
        const active = tab.id === pageId;
        return (
          <div
            key={tab.id}
            onContextMenu={(event) => openMenu(event, index)}
            onAuxClick={(event) => {
              if (event.button === 1) {
                event.preventDefault();
                onClose(index);
              }
            }}
            className={cn(
              "group flex h-8 min-w-0 max-w-[200px] shrink-0 items-center rounded-[var(--lm-radius-control)] border pr-0.5 transition-colors",
              active
                ? "border-line bg-surface text-ink"
                : "border-transparent text-muted hover:bg-hover hover:text-ink",
            )}
          >
            <Link
              href={`/p/${tab.id}`}
              aria-current={active ? "page" : undefined}
              title={tab.title}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-1 pl-2"
            >
              <PageIcon icon={tab.icon} size={13} />
              <span className="truncate text-[12px]">{tab.title}</span>
            </Link>
            <button
              type="button"
              aria-label={`关闭标签 ${tab.title}`}
              title="关闭标签"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onClose(index);
              }}
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-faint transition-colors hover:bg-hover hover:text-ink",
                active
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
              )}
            >
              <X size={11} />
            </button>
          </div>
        );
      })}

      {menu &&
        menuTab &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`标签 ${menuTab.title}`}
            className="lm-popover"
            style={{
              position: "fixed",
              left: menu.x,
              top: menu.y,
              width: MENU_WIDTH,
              minWidth: MENU_WIDTH,
              padding: 4,
            }}
          >
            <button
              type="button"
              role="menuitem"
              className="lm-popover-item disabled:pointer-events-none disabled:opacity-40"
              onClick={() => {
                setMenu(null);
                onClose(menu.index);
              }}
            >
              <span className="lm-popover-icon">
                <X size={15} />
              </span>
              <span className="lm-popover-label">关闭</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={tabs.length <= 1}
              className="lm-popover-item disabled:pointer-events-none disabled:opacity-40"
              onClick={() => {
                setMenu(null);
                onCloseOthers(menuTab.id);
              }}
            >
              <span className="lm-popover-icon">
                <X size={15} />
              </span>
              <span className="lm-popover-label">关闭其他</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={menu.index >= tabs.length - 1}
              className="lm-popover-item disabled:pointer-events-none disabled:opacity-40"
              onClick={() => {
                setMenu(null);
                onCloseRight(menu.index);
              }}
            >
              <span className="lm-popover-icon">
                <ArrowRight size={15} />
              </span>
              <span className="lm-popover-label">关闭右侧</span>
            </button>
            <div className="lm-popover-sep" />
            <button
              type="button"
              role="menuitem"
              className="lm-popover-item disabled:pointer-events-none disabled:opacity-40"
              onClick={() => {
                setMenu(null);
                onCloseAll();
              }}
            >
              <span className="lm-popover-icon">
                <Trash size={15} />
              </span>
              <span className="lm-popover-label">关闭全部</span>
            </button>
          </div>,
          document.body,
        )}
    </nav>
  );
}
