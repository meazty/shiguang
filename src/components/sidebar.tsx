"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight } from "@/components/ui/icons";
import {
  CalendarDots,
  FileText,
  GearSix,
  House,
  MagnifyingGlass,
  Plus,
  Star,
} from "@/components/ui/icons";
import { SettingsDialog } from "@/components/settings-dialog";
import { PageIcon } from "@/components/page-icon";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Page } from "@/lib/types";
import { loadSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

type Node = Page & { children: Node[] };

function buildTree(pages: Page[]): Node[] {
  const map = new Map<string, Node>();
  for (const page of pages) map.set(page.id, { ...page, children: [] });
  const roots: Node[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const sort = (list: Node[]) => {
    list.sort((a, b) => a.position.localeCompare(b.position));
    list.forEach((n) => sort(n.children));
  };
  sort(roots);
  return roots;
}

export function Sidebar({
  pages,
  dbPath,
  onOpenPalette,
  onNavigate,
}: {
  pages: Page[];
  dbPath: string;
  onOpenPalette: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const tree = useMemo(() => buildTree(pages), [pages]);
  const favorites = useMemo(
    () => pages.filter((page) => page.pinned).slice(0, 6),
    [pages],
  );
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prefs, setPrefs] = useState({ showFavorites: true, showDaily: true });

  useEffect(() => {
    const sync = () => {
      const settings = loadSettings();
      setPrefs({
        showFavorites: settings.showFavorites,
        showDaily: settings.showDaily,
      });
    };
    sync();
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, []);

  async function createPage(parentId: string | null) {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ parentId, title: "" }),
      });
      const data = (await res.json()) as { page: Page };
      router.push(`/p/${data.page.id}`);
      router.refresh();
      onNavigate?.();
    } finally {
      setCreating(false);
    }
  }

  function toggle(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function renderNode(node: Node, depth: number) {
    const active = pathname === `/p/${node.id}`;
    const isCollapsed = collapsed.has(node.id);
    const hasChildren = node.children.length > 0;

    return (
      <div key={node.id}>
        <div
          className={cn(
            "sidebar-row group relative flex h-[28px] items-center gap-0.5 rounded-[5px] pr-1 text-[14px] transition-colors",
            active
              ? "bg-active font-medium text-ink"
              : "text-muted hover:bg-hover hover:text-ink",
          )}
          style={{ paddingLeft: depth * 12 + 2 }}
        >
          <button
            onClick={() => toggle(node.id)}
            className={cn(
              "flex h-5 w-4 shrink-0 items-center justify-center rounded text-faint transition-opacity hover:bg-hover hover:text-ink",
              hasChildren ? "opacity-100" : "pointer-events-none opacity-0",
            )}
            aria-label="折叠"
          >
            <ChevronRight
              size={14}
              className={cn(
                "transition-transform duration-150",
                !isCollapsed && "rotate-90",
              )}
            />
          </button>
          <Link
            href={`/p/${node.id}`}
            onClick={onNavigate}
            className="flex min-w-0 flex-1 items-center gap-1.5 py-[3px]"
          >
            <span className="flex w-[20px] shrink-0 items-center justify-center">
              <PageIcon icon={node.icon} size={18} />
            </span>
            <span className="truncate">{node.title.trim() || "未命名"}</span>
          </Link>
          <button
            onClick={() => createPage(node.id)}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-faint opacity-0 transition hover:bg-canvas hover:text-ink group-hover:opacity-100"
            aria-label="新建子页面"
            title="新建子页面"
          >
            <Plus size={17} />
          </button>
        </div>
        {hasChildren && !isCollapsed && (
          <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  }

  return (
    <aside className="flex h-full w-[258px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-1 px-2.5 pt-2.5 pb-1">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 transition-colors hover:bg-hover"
        >
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded-[5px] bg-ink text-[11px] font-semibold text-canvas shadow-sm">
            拾
          </span>
          <span className="truncate text-[14px] font-medium tracking-tight">
            拾光
          </span>
          <ChevronDown size={14} className="shrink-0 text-faint" />
        </Link>
        <button
          onClick={() => setSettingsOpen(true)}
          className="ghost-btn h-7 w-7 justify-center p-0"
          aria-label="设置"
          title="设置"
        >
          <GearSix size={18} />
        </button>
      </div>

      <div className="px-2 pt-1">
        <button
          onClick={onOpenPalette}
          className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-[13px] text-faint transition-colors hover:bg-hover hover:text-muted"
        >
          <MagnifyingGlass size={18} />
          <span className="flex-1 text-left">搜索</span>
          <kbd className="rounded border border-line bg-canvas px-1 text-[10px] leading-4 text-faint">
            ⌘K
          </kbd>
        </button>
      </div>

      <div className="px-2 pt-0.5">
        <NavItem
          href="/"
          icon={<House size={18} />}
          label="首页"
          active={pathname === "/"}
          onNavigate={onNavigate}
        />
        {prefs.showDaily && (
          <NavItem
            href="/daily"
            icon={<CalendarDots size={18} />}
            label="今日笔记"
            onNavigate={onNavigate}
          />
        )}
      </div>

      {prefs.showFavorites && favorites.length > 0 && (
        <div className="mt-3 px-2">
          <p className="px-2 pb-1 text-[11px] font-medium text-faint">收藏</p>
          {favorites.map((page) => (
            <Link
              key={page.id}
              href={`/p/${page.id}`}
              onClick={onNavigate}
              className={cn(
                "sidebar-row flex h-[28px] items-center gap-2 rounded-[5px] px-2 text-[14px] transition-colors",
                pathname === `/p/${page.id}`
                  ? "bg-active font-medium text-ink"
                  : "text-muted hover:bg-hover hover:text-ink",
              )}
            >
              <Star size={14} className="shrink-0 fill-current text-[#DFAB01]" />
              <span className="truncate">{page.title.trim() || "未命名"}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between px-3 pb-1">
        <span className="text-[11px] font-medium text-faint">页面</span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => createPage(null)}
            className="flex h-5 w-5 items-center justify-center rounded text-faint transition hover:bg-hover hover:text-ink"
            aria-label="新建页面"
            title="新建页面"
          >
            <Plus size={17} />
          </button>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {tree.length === 0 ? (
          <button
            onClick={() => createPage(null)}
            className="mt-1 w-full rounded-md border border-dashed border-line-strong px-3 py-6 text-[12.5px] text-faint transition-colors hover:border-accent hover:text-accent"
          >
            新建第一篇笔记
          </button>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </nav>

      <div className="flex items-center justify-between border-t border-line px-2.5 py-2">
        <button
          onClick={() => createPage(null)}
          className="flex h-7 items-center gap-1.5 rounded-[5px] px-1.5 text-[13px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <Plus size={17} />
          新建页面
        </button>
        <ThemeToggle />
      </div>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        dbPath={dbPath}
      />
    </aside>
  );
}

function NavItem({
  href,
  icon,
  label,
  active,
  onNavigate,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "sidebar-row flex h-[28px] items-center gap-2 rounded-[5px] px-2 text-[14px] transition-colors",
        active
          ? "bg-active font-medium text-ink"
          : "text-muted hover:bg-hover hover:text-ink",
      )}
    >
      <span className="flex w-[20px] shrink-0 items-center justify-center text-faint">{icon}</span>
      {label}
    </Link>
  );
}
