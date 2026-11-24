"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight } from "@/components/ui/icons";
import {
  ArrowUp,
  ArrowUpRight,
  CalendarDots,
  Clock,
  Copy,
  FileText,
  GearSix,
  House,
  Link as LinkIcon,
  MagnifyingGlass,
  More,
  Plus,
  Star,
  Trash,
  Type,
} from "@/components/ui/icons";
import { SettingsDialog } from "@/components/settings-dialog";
import { PageIcon } from "@/components/page-icon";
import { PagePicker } from "@/components/page/pickers";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Page } from "@/lib/types";
import { loadSettings } from "@/lib/settings";
import { cn, relativeTime } from "@/lib/utils";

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
  const [menu, setMenu] = useState<{
    page: Page;
    left: number;
    top: number;
  } | null>(null);
  const [renaming, setRenaming] = useState<{
    id: string;
    value: string;
  } | null>(null);
  const [movePage, setMovePage] = useState<Page | null>(null);
  const renameRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    setMenu(null);
  }, [pathname]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest(".page-row-menu")) return;
      if (target.closest('[data-page-menu-trigger="true"]')) return;
      setMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  useEffect(() => {
    if (!renaming) return;
    requestAnimationFrame(() => {
      renameRef.current?.focus();
      renameRef.current?.select();
    });
    // only when entering rename mode, not on each keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renaming?.id]);

  async function patchPage(id: string, patch: Record<string, unknown>) {
    await fetch(`/api/pages/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    router.refresh();
  }

  async function duplicate(pageId: string) {
    const response = await fetch(`/api/pages/${pageId}/duplicate`, {
      method: "POST",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { page?: Page };
    if (data.page) {
      router.push(`/p/${data.page.id}`);
      router.refresh();
      onNavigate?.();
    }
  }

  async function copyLink(pageId: string) {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/p/${pageId}`,
      );
    } catch {
      /* clipboard may be blocked */
    }
  }

  function openMenu(page: Page, trigger: HTMLElement) {
    const rect = trigger.getBoundingClientRect();
    const width = 252;
    let left = rect.right + 8;
    if (left + width + 16 > window.innerWidth) {
      left = Math.max(16, rect.left - width - 8);
    }
    const top = Math.min(Math.max(12, rect.top - 6), window.innerHeight - 460);
    setMenu({ page, left, top: Math.max(12, top) });
  }

  function commitRename() {
    if (!renaming) return;
    const { id, value } = renaming;
    setRenaming(null);
    const current = pages.find((page) => page.id === id)?.title ?? "";
    if (value !== current) {
      void patchPage(id, { title: value });
      router.refresh();
    }
  }

  const descendantIds = useMemo(() => {
    if (!movePage) return new Set<string>();
    const byParent = new Map<string, string[]>();
    for (const page of pages) {
      if (!page.parentId) continue;
      const list = byParent.get(page.parentId) ?? [];
      list.push(page.id);
      byParent.set(page.parentId, list);
    }
    const out = new Set<string>([movePage.id]);
    const stack = [movePage.id];
    while (stack.length) {
      const current = stack.pop() as string;
      for (const child of byParent.get(current) ?? []) {
        if (!out.has(child)) {
          out.add(child);
          stack.push(child);
        }
      }
    }
    return out;
  }, [movePage, pages]);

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
          {renaming?.id === node.id ? (
            <input
              ref={renameRef}
              value={renaming.value}
              onChange={(event) =>
                setRenaming({ id: node.id, value: event.target.value })
              }
              onBlur={commitRename}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitRename();
                if (event.key === "Escape") setRenaming(null);
              }}
              className="min-w-0 flex-1 truncate rounded-[4px] border border-accent bg-canvas px-1 py-[2px] text-[14px] outline-none"
            />
          ) : (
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
          )}
          <button
            onClick={() => createPage(node.id)}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-faint opacity-0 transition hover:bg-canvas hover:text-ink group-hover:opacity-100"
            aria-label="新建子页面"
            title="新建子页面"
          >
            <Plus size={17} />
          </button>
          <button
            data-page-menu-trigger="true"
            onClick={(event) => openMenu(node, event.currentTarget)}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-faint opacity-0 transition hover:bg-canvas hover:text-ink group-hover:opacity-100"
            aria-label="页面更多"
            title="页面更多"
          >
            <More size={17} />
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

      {menu && (
        <div
          className="page-row-menu lm-popover"
          role="menu"
          style={{
            position: "fixed",
            left: menu.left,
            top: menu.top,
            width: 252,
          }}
        >
          <p className="px-2.5 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
            页面
          </p>
          <button
            className="lm-popover-item"
            onClick={() => {
              void patchPage(menu.page.id, { pinned: !menu.page.pinned });
              setMenu(null);
            }}
          >
            <span className="lm-popover-icon">
              <Star
                size={20}
                className={
                  menu.page.pinned ? "fill-current text-[#DFAB01]" : undefined
                }
              />
            </span>
            <span className="lm-popover-label">
              {menu.page.pinned ? "取消最爱" : "添加到最爱"}
            </span>
          </button>
          <button
            className="lm-popover-item"
            onClick={() => {
              void copyLink(menu.page.id);
              setMenu(null);
            }}
          >
            <span className="lm-popover-icon">
              <LinkIcon size={20} />
            </span>
            <span className="lm-popover-label">拷贝链接</span>
          </button>
          <button
            className="lm-popover-item"
            onClick={() => {
              void duplicate(menu.page.id);
              setMenu(null);
            }}
          >
            <span className="lm-popover-icon">
              <Copy size={20} />
            </span>
            <span className="lm-popover-label">创建副本</span>
          </button>
          <button
            className="lm-popover-item"
            onClick={() => {
              setRenaming({ id: menu.page.id, value: menu.page.title });
              setMenu(null);
            }}
          >
            <span className="lm-popover-icon">
              <Type size={20} />
            </span>
            <span className="lm-popover-label">重命名</span>
          </button>
          <button
            className="lm-popover-item"
            onClick={() => {
              setMovePage(menu.page);
              setMenu(null);
            }}
          >
            <span className="lm-popover-icon">
              <ArrowUp size={20} />
            </span>
            <span className="lm-popover-label">移动到</span>
          </button>
          <div className="lm-popover-sep" />
          <button
            className="lm-popover-item is-danger"
            onClick={() => {
              void patchPage(menu.page.id, { archived: true }).then(() => {
                if (pathname === `/p/${menu.page.id}`) router.push("/");
              });
              setMenu(null);
            }}
          >
            <span className="lm-popover-icon">
              <Trash size={20} />
            </span>
            <span className="lm-popover-label">移至垃圾箱</span>
          </button>
          <div className="lm-popover-sep" />
          <button
            className="lm-popover-item"
            onClick={() => {
              window.open(`/p/${menu.page.id}`, "_blank", "noopener");
              setMenu(null);
            }}
          >
            <span className="lm-popover-icon">
              <ArrowUpRight size={20} />
            </span>
            <span className="lm-popover-label">在新标签页中打开</span>
          </button>
          <div className="lm-popover-sep" />
          <p className="flex items-center gap-1.5 px-2.5 pb-2 pt-1 text-[11.5px] text-faint">
            <Clock size={14} />
            上次编辑 {relativeTime(menu.page.updatedAt)}
          </p>
        </div>
      )}

      <PagePicker
        open={Boolean(movePage)}
        onClose={() => setMovePage(null)}
        excludeId={movePage?.id}
        filter={(page) => !descendantIds.has(page.id)}
        onRoot={() => {
          if (!movePage) return;
          void patchPage(movePage.id, { parentId: null });
          setMovePage(null);
        }}
        onSelect={(target) => {
          if (!movePage) return;
          void patchPage(movePage.id, { parentId: target.id });
          setMovePage(null);
        }}
      />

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
