"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronRight } from "@/components/ui/icons";
import {
  Archive,
  ArrowUp,
  ArrowUpRight,
  CalendarDots,
  CheckSquare,
  Clock,
  Copy,
  FileText,
  GearSix,
  House,
  Link as LinkIcon,
  MagnifyingGlass,
  More,
  PanelLeftClose,
  Plus,
  Star,
  Trash,
  Type,
} from "@/components/ui/icons";
import { SettingsDialog } from "@/components/settings-dialog";
import { NotificationCenter } from "@/components/notifications";
import { PageIcon } from "@/components/page-icon";
import { PagePicker } from "@/components/page/pickers";
import { ThemeToggle } from "@/components/theme-toggle";
import { NewPageButton } from "@/components/new-page-button";
import type { Page } from "@/lib/types";
import { loadSettings } from "@/lib/settings";
import {
  getActiveWorkspaceId,
  setActiveWorkspaceId,
  WORKSPACE_EVENT,
} from "@/lib/active-workspace";
import type { Workspace } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { cn, relativeTime } from "@/lib/utils";
import {
  TAG_COLOR_LABELS,
  tagColorClass,
  tagColorIndex,
} from "@/lib/tag-color";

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

function SidebarComponent({
  pages,
  dbPath,
  onOpenPalette,
  onNavigate,
  width,
  onHide,
}: {
  pages: Page[];
  dbPath: string;
  onOpenPalette: () => void;
  onNavigate?: () => void;
  width?: number;
  onHide?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? workspaces[0] ?? null;
  const scopedPages = useMemo(
    () => (activeId ? pages.filter((page) => !page.workspaceId || page.workspaceId === activeId) : pages),
    [pages, activeId],
  );
  const tree = useMemo(() => buildTree(scopedPages), [scopedPages]);
  const sidebarTags = useMemo(
    () =>
      Array.from(
        new Set(scopedPages.flatMap((page) => page.tags ?? [])),
      ).sort((a, b) => a.localeCompare(b, "zh-CN")),
    [scopedPages],
  );
  const sidebarTagGroups = useMemo(() => {
    const groups = new Map<number, string[]>();
    for (const tag of sidebarTags.slice(0, 8)) {
      const color = tagColorIndex(tag);
      groups.set(color, [...(groups.get(color) ?? []), tag]);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a - b)
      .map(([color, tags]) => ({
        color,
        label: TAG_COLOR_LABELS[color],
        tags: tags.sort((a, b) => a.localeCompare(b, "zh-CN")),
      }));
  }, [sidebarTags]);
  const favorites = useMemo(
    () => scopedPages.filter((page) => page.pinned).slice(0, 6),
    [scopedPages],
  );
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prefs, setPrefs] = useState({
    showBrand: true,
    showFavorites: true,
    showDaily: true,
  });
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
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    mode: "before" | "after" | "inside";
  } | null>(null);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [app, setApp] = useState({
    name: "拾光",
    logo: null as string | null,
    description: "把散落的片刻收进一页纸",
  });
  const renameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => {
      const settings = loadSettings();
      setPrefs({
        showBrand: settings.showBrand,
        showFavorites: settings.showFavorites,
        showDaily: settings.showDaily,
      });
    };
    sync();
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, []);

  useEffect(() => {
    const loadApp = () =>
      fetch("/api/app-identity")
        .then((response) => response.json())
        .then((data: { identity?: typeof app }) => {
          if (data.identity) setApp(data.identity);
        })
        .catch(() => undefined);
    void loadApp();
    const onIdentity = (event: Event) => {
      const detail = (event as CustomEvent<typeof app>).detail;
      if (detail) setApp(detail);
    };
    window.addEventListener("shiguang:app-identity", onIdentity);
    return () => window.removeEventListener("shiguang:app-identity", onIdentity);
  }, []);

  useEffect(() => {
    fetch("/api/workspaces")
      .then((response) => response.json())
      .then((data: { workspaces?: Workspace[]; activeId?: string | null }) => {
        const list = data.workspaces ?? [];
        setWorkspaces(list);
        const preferred = data.activeId ?? getActiveWorkspaceId();
        const valid = list.some((workspace) => workspace.id === preferred);
        const id = valid ? preferred! : (list[0]?.id ?? null);
        setActiveId(id);
        if (id) setActiveWorkspaceId(id);
      })
      .catch(() => setWorkspaces([]));
  }, []);

  useEffect(() => {
    const sync = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (id) setActiveId(id);
    };
    window.addEventListener(WORKSPACE_EVENT, sync);
    return () => window.removeEventListener(WORKSPACE_EVENT, sync);
  }, []);

  useEffect(() => {
    document.title = `${app.name} · ${app.description}`;
  }, [app]);

  async function chooseWorkspace(id: string) {
    setActiveId(id);
    setActiveWorkspaceId(id);
    setWorkspaceMenuOpen(false);
    try {
      await fetch("/api/workspaces/active", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspaceId: id }),
      });
    } catch {
      /* local selection still works if the request fails */
    }
  }

  async function createPage(parentId: string | null) {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          parentId,
          title: "",
          workspaceId: activeWorkspace?.id ?? null,
        }),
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
      if (event.key === "Escape") {
        setMenu(null);
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (!event.shiftKey && key === "d") {
        event.preventDefault();
        void duplicate(menu.page.id);
        setMenu(null);
        return;
      }
      if (event.shiftKey && key === "r") {
        event.preventDefault();
        setRenaming({ id: menu.page.id, value: menu.page.title });
        setMenu(null);
        return;
      }
      if (event.shiftKey && key === "p") {
        event.preventDefault();
        setMovePage(menu.page);
        setMenu(null);
        return;
      }
      if (event.shiftKey && event.key === "Enter") {
        event.preventDefault();
        window.open(`/p/${menu.page.id}`, "_blank", "noopener");
        setMenu(null);
      }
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
    const width = 265;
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

  function isWithin(candidateId: string, ancestorId: string): boolean {
    let cursor = pages.find((page) => page.id === candidateId)?.parentId ?? null;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      if (cursor === ancestorId) return true;
      seen.add(cursor);
      cursor = pages.find((page) => page.id === cursor)?.parentId ?? null;
    }
    return false;
  }

  async function finishDrag(
    event: React.DragEvent,
    node: Node,
    mode: "before" | "after" | "inside",
  ) {
    event.preventDefault();
    event.stopPropagation();
    const id = dragId;
    setDragId(null);
    setDropTarget(null);
    if (!id || id === node.id) return;
    if (isWithin(node.id, id)) return;
    if (mode === "inside") {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(node.id);
        return next;
      });
    }
    await fetch(`/api/pages/${id}/move`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        mode === "inside"
          ? { parentId: node.id }
          : {
              parentId: node.parentId,
              ...(mode === "before"
                ? { beforeId: node.id }
                : { afterId: node.id }),
            },
      ),
    });
    router.refresh();
  }

  function renderNode(node: Node, depth: number) {
    const active = pathname === `/p/${node.id}`;
    const isCollapsed = collapsed.has(node.id);
    const hasChildren = node.children.length > 0;
    const dropMode = dropTarget?.id === node.id ? dropTarget.mode : null;

    return (
      <div key={node.id}>
        <div
          draggable={renaming?.id !== node.id}
          data-page-row={node.id}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", node.id);
            setDragId(node.id);
            setDropTarget(null);
          }}
          onDragEnd={() => {
            setDragId(null);
            setDropTarget(null);
          }}
          onDragOver={(event) => {
            if (!dragId || dragId === node.id || isWithin(node.id, dragId)) {
              return;
            }
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio = (event.clientY - rect.top) / rect.height;
            setDropTarget({
              id: node.id,
              mode: ratio < 0.3 ? "before" : ratio > 0.7 ? "after" : "inside",
            });
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as globalThis.Node)) {
              setDropTarget((current) =>
                current?.id === node.id ? null : current,
              );
            }
          }}
          onDrop={(event) => {
            if (dropMode) void finishDrag(event, node, dropMode);
          }}
          className={cn(
            "sidebar-row group relative flex h-[28px] items-center gap-0.5 rounded-[var(--lm-radius-control)] pr-1 text-[14px] transition-colors",
            active
              ? "bg-active font-medium text-ink"
              : "text-muted hover:bg-hover hover:text-ink",
            dragId === node.id && "is-dragging",
            dropMode === "before" && "drop-before",
            dropMode === "after" && "drop-after",
            dropMode === "inside" && "drop-inside",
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
              className="lm-field is-open h-6 min-w-0 flex-1 truncate rounded-none px-1 text-[14px]"
            />
          ) : (
            <Link
              href={`/p/${node.id}`}
              onClick={onNavigate}
              draggable={false}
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
    <aside
      className="flex h-full w-full shrink-0 flex-col border-r border-line bg-surface"
      style={width ? { width } : undefined}
    >
                  <div className="relative px-2 pb-1 pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWorkspaceMenuOpen((value) => !value)}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[var(--lm-radius-control)] px-1.5 text-left transition-colors hover:bg-hover"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[var(--lm-radius-control)] bg-canvas text-[12px]">
              {activeWorkspace?.icon ? (
                <PageIcon icon={activeWorkspace.icon} size={24} />
              ) : (
                activeWorkspace?.name.slice(0, 1)
              )}
            </span>
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold tracking-tight">
              {activeWorkspace?.name ?? "默认空间"}
            </span>
            <ChevronDown size={13} className="shrink-0 text-faint" />
          </button>
          <NotificationCenter />
          <button
            onClick={() => setSettingsOpen(true)}
            className="ghost-btn h-8 w-8 shrink-0 justify-center p-0"
            aria-label="设置"
            title="设置"
          >
            <GearSix size={18} />
          </button>
        </div>

        {workspaceMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setWorkspaceMenuOpen(false)}
            />
            <div className="lm-popover absolute left-2 top-12 z-40 w-[250px]">
              <p className="lm-popover-heading">工作空间</p>
              {workspaces.map((workspace) => (
                <button
                  key={workspace.id}
                  type="button"
                  onClick={() => void chooseWorkspace(workspace.id)}
                  className="lm-popover-item"
                >
                  <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center overflow-hidden rounded-[var(--lm-radius-control)] text-[13px]">
                    {workspace.icon ? (
                      <PageIcon icon={workspace.icon} size={18} />
                    ) : (
                      workspace.name.slice(0, 1)
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {workspace.name}
                  </span>
                  {workspace.id === activeWorkspace?.id && (
                    <Check size={14} className="text-muted" />
                  )}
                </button>
              ))}
              <div className="lm-popover-sep" />
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="lm-popover-item"
              >
                <GearSix size={18} />
                管理工作空间…
              </button>
            </div>
          </>
        )}
      </div>

      <div className="px-2 pt-1">
        <button
          onClick={onOpenPalette}
          className="flex h-7 w-full items-center gap-2 rounded-[var(--lm-radius-control)] px-2 text-[13px] text-faint transition-colors hover:bg-hover hover:text-muted"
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
        <NavItem
          href="/tasks"
          icon={<CheckSquare size={18} />}
          label="待办"
          active={pathname === "/tasks"}
          onNavigate={onNavigate}
        />
        <NavItem
          href="/inbox"
          icon={<Archive size={18} />}
          label="收集箱"
          active={pathname === "/inbox"}
          onNavigate={onNavigate}
        />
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
                "sidebar-row flex h-[28px] items-center gap-2 rounded-[var(--lm-radius-control)] px-2 text-[14px] transition-colors",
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

      {sidebarTags.length > 0 && (
        <div className="mt-3 px-2">
          <div className="flex items-center justify-between px-2 pb-1">
            <p className="text-[11px] font-medium text-faint">标签</p>
            <Link
              href="/tags"
              onClick={onNavigate}
              className="text-[10.5px] text-faint transition-colors hover:text-ink"
            >
              管理
            </Link>
          </div>
          <div className="space-y-1 px-1">
            {sidebarTagGroups.map((group) => (
              <div
                key={group.color}
                className="flex flex-wrap items-center gap-1"
              >
                <span
                  title={group.label}
                  className={`tag-dot ml-1 h-1.5 w-1.5 shrink-0 rounded-full tag-color-${group.color}`}
                />
                {group.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/tags/${encodeURIComponent(tag)}`}
                    onClick={onNavigate}
                    className={cn(
                      "tag-chip rounded-full border px-2 py-0.5 text-[11.5px] transition-colors",
                      tagColorClass(tag),
                    )}
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            ))}
          </div>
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
          <NewPageButton
            iconSize={16}
            className="mt-1 w-full justify-center rounded-md border border-dashed border-line-strong px-3 py-6 text-[12.5px] text-faint transition-colors hover:border-accent hover:text-accent"
          />
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </nav>

      <div className="flex items-center justify-between border-t border-line px-2.5 py-2">
        <NewPageButton
          iconSize={17}
          className="h-7 rounded-[var(--lm-radius-control)] px-1.5 text-[13px] text-muted transition-colors hover:bg-hover hover:text-ink"
        />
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
            width: 265,
          }}
        >
          <p className="lm-popover-heading">页面</p>
          <PageMenuItem
            icon={
              <Star
                size={18}
                stroke={1.6}
                className={
                  menu.page.pinned ? "fill-current text-[#DFAB01]" : undefined
                }
              />
            }
            label={menu.page.pinned ? "取消收藏" : "收藏页面"}
            onClick={() => {
              void patchPage(menu.page.id, { pinned: !menu.page.pinned });
              setMenu(null);
            }}
          />
          <div className="lm-popover-sep" />
          <PageMenuItem
            icon={<LinkIcon size={18} stroke={1.6} />}
            label="拷贝链接"
            onClick={() => {
              void copyLink(menu.page.id);
              setMenu(null);
            }}
          />
          <PageMenuItem
            icon={<Copy size={18} stroke={1.6} />}
            label="创建副本"
            shortcut="Ctrl+D"
            onClick={() => {
              void duplicate(menu.page.id);
              setMenu(null);
            }}
          />
          <PageMenuItem
            icon={<Type size={18} stroke={1.6} />}
            label="重命名"
            shortcut="Ctrl+⇧+R"
            onClick={() => {
              setRenaming({ id: menu.page.id, value: menu.page.title });
              setMenu(null);
            }}
          />
          <PageMenuItem
            icon={<ArrowUp size={18} stroke={1.6} />}
            label="移动到"
            shortcut="Ctrl+⇧+P"
            onClick={() => {
              setMovePage(menu.page);
              setMenu(null);
            }}
          />
          <PageMenuItem
            icon={<Trash size={18} stroke={1.6} />}
            label="移至垃圾箱"
            danger
            onClick={() => {
              void patchPage(menu.page.id, { archived: true }).then(() => {
                if (pathname === `/p/${menu.page.id}`) router.push("/");
              });
              setMenu(null);
            }}
          />
          <div className="lm-popover-sep" />
          <PageMenuItem
            icon={<ArrowUpRight size={18} stroke={1.6} />}
            label="在新标签页中打开"
            shortcut="Ctrl+⇧+↩"
            onClick={() => {
              window.open(`/p/${menu.page.id}`, "_blank", "noopener");
              setMenu(null);
            }}
          />
          <div className="lm-popover-sep" />
          <div className="lm-popover-foot">
            <p className="lm-popover-foot-label">上次编辑日期</p>
            <div className="lm-popover-foot-row">
              <span className="lm-popover-avatar">拾</span>
              <span>我</span>
            </div>
            <p className="lm-popover-foot-date">
              {formatDateTime(menu.page.updatedAt, loadSettings())}
            </p>
          </div>
        </div>
      )}
      <PagePicker
        open={Boolean(movePage)}
        title="移动到"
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
        "sidebar-row flex h-[28px] items-center gap-2 rounded-[var(--lm-radius-control)] px-2 text-[14px] transition-colors",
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
function PageMenuItem({
  icon,
  label,
  shortcut,
  danger,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      role="menuitem"
      className={cn("lm-popover-item", danger && "is-danger")}
      onClick={onClick}
    >
      <span className="lm-popover-icon">{icon}</span>
      <span className="lm-popover-label">{label}</span>
      {shortcut && <span className="lm-popover-shortcut">{shortcut}</span>}
    </button>
  );
}
export const Sidebar = memo(SidebarComponent);