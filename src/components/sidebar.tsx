"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
} from "@/components/ui/icons";
import {
  Archive,
  ArrowUp,
  ArrowUpRight,
  CalendarDots,
  CheckSquare,
  Clock,
  Copy,
  Download,
  DotsSixVertical,
  FileText,
  GearSix,
  House,
  Logout,
  Link as LinkIcon,
  Lock,
  MagnifyingGlass,
  More,
  MoreVertical,
  PanelLeftClose,
  Plus,
  Puzzle,
  ShareNetwork,
  Star,
  Target,
  Trash,
  Type,
  Upload,
} from "@/components/ui/icons";
import { SettingsDialog } from "@/components/settings-dialog";
import { ImportMarkdown } from "@/components/import-markdown";
import { NotificationCenter } from "@/components/notifications";
import { PageIcon } from "@/components/page-icon";
import { PagePicker } from "@/components/page/pickers";
import { preloadPageView } from "@/components/page/page-client";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/page/modal";
import { useConfirm } from "@/components/ui/confirm";
import { ThemeToggle } from "@/components/theme-toggle";
import { NewPageButton } from "@/components/new-page-button";
import { LocalDrafts } from "@/components/local-drafts";
import type { Page } from "@/lib/types";
import { loadSettings, applySettings, type PageSort } from "@/lib/settings";
import {
  getActiveWorkspaceId,
  setActiveWorkspaceId,
  WORKSPACE_EVENT,
} from "@/lib/active-workspace";
import type { Workspace } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { cn, relativeTime } from "@/lib/utils";
import { tagColorClass } from "@/lib/tag-color";

type Node = Page & { children: Node[] };

function comparePages(a: Page, b: Page, sort: PageSort): number {
  if (sort === "updated") {
    return (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0);
  }
  if (sort === "created") {
    return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
  }
  if (sort === "title") {
    return (a.title || "未命名").localeCompare(b.title || "未命名", "zh-CN");
  }
  return a.position.localeCompare(b.position);
}

function buildTree(pages: Page[], sort: PageSort = "manual"): Node[] {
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
  const sortNodes = (list: Node[]) => {
    list.sort((a, b) => comparePages(a, b, sort));
    list.forEach((n) => sortNodes(n.children));
  };
  sortNodes(roots);
  return roots;
}

const PAGE_SORT_OPTIONS: {
  value: PageSort;
  label: string;
  icon: typeof Clock;
}[] = [
  { value: "manual", label: "手动排序", icon: DotsSixVertical },
  { value: "updated", label: "最近更新", icon: Clock },
  { value: "created", label: "创建时间", icon: CalendarDots },
  { value: "title", label: "标题", icon: Type },
];

const HEADER_MENU_WIDTH = 204;
const HEADER_MENU_HEIGHT = 344;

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
  const searchParams = useSearchParams();
  const currentPage = pathname.startsWith("/p/")
    ? pages.find((item) => item.id === pathname.slice(3))
    : null;
  const currentParent = currentPage?.parentId
    ? pages.find((item) => item.id === currentPage.parentId)
    : null;
  const dailyActive =
    pathname === "/daily" ||
    pathname.startsWith("/daily/") ||
    searchParams.get("from") === "daily" ||
    currentParent?.title.trim() === "日记";
  const router = useRouter();
  const confirm = useConfirm();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeId) ?? workspaces[0] ?? null;
  const scopedPages = useMemo(
    () => (activeId ? pages.filter((page) => !page.workspaceId || page.workspaceId === activeId) : pages),
    [pages, activeId],
  );
  const [pageLimit, setPageLimit] = useState(80);
  const [pageSort, setPageSort] = useState<PageSort>("manual");
  useEffect(() => {
    const stored = loadSettings().pageSort;
    if (stored) setPageSort(stored);
  }, []);
  const tree = useMemo(
    () => buildTree(scopedPages, pageSort),
    [scopedPages, pageSort],
  );
  const expandableIds = useMemo(() => {
    const ids: string[] = [];
    const walk = (nodes: Node[]) => {
      for (const node of nodes) {
        if (node.children.length > 0) {
          ids.push(node.id);
          walk(node.children);
        }
      }
    };
    walk(tree);
    return ids;
  }, [tree]);

  useEffect(() => {
    setPageLimit(80);
  }, [activeId]);

  const visibleTree = tree.slice(0, pageLimit);
  const sidebarTags = useMemo(
    () =>
      Array.from(
        new Set(scopedPages.flatMap((page) => page.tags ?? [])),
      ).sort((a, b) => a.localeCompare(b, "zh-CN")),
    [scopedPages],
  );
  const favorites = useMemo(
    () => scopedPages.filter((page) => page.pinned).slice(0, 6),
    [scopedPages],
  );
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const canCollapse = expandableIds.some((id) => !collapsed.has(id));
  const canExpand = expandableIds.some((id) => collapsed.has(id));
  const [locatedId, setLocatedId] = useState<string | null>(null);
  const [headerMenu, setHeaderMenu] = useState<
    { left: number; top: number } | null
  >(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!headerMenu) return;
    const close = () => setHeaderMenu(null);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof globalThis.Node &&
        (headerMenuRef.current?.contains(target) ||
          moreButtonRef.current?.contains(target))
      ) {
        return;
      }
      close();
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
  }, [headerMenu]);
  const [childLimits, setChildLimits] = useState<Record<string, number>>({});
  useEffect(() => {
    const onLocate = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      const ancestors: string[] = [];
      let cursor = pages.find((item) => item.id === id);
      while (cursor?.parentId) {
        const parentId = cursor.parentId;
        ancestors.push(parentId);
        cursor = pages.find((item) => item.id === parentId);
      }
      if (ancestors.length > 0) {
        setCollapsed((prev) => {
          const next = new Set(prev);
          ancestors.forEach((ancestor) => next.delete(ancestor));
          return next;
        });
      }
      const pathIds = [...ancestors].reverse().concat(id);
      setChildLimits((current) => {
        let next: Record<string, number> | null = null;
        for (let i = 0; i < pathIds.length - 1; i += 1) {
          const childIndex = pages
            .filter((item) => item.parentId === pathIds[i])
            .findIndex((item) => item.id === pathIds[i + 1]);
          if (childIndex < 0) continue;
          const needed = childIndex + 1;
          if ((current[pathIds[i]] ?? 40) >= needed) continue;
          next ??= { ...current };
          next[pathIds[i]] = needed;
        }
        return next ?? current;
      });
      const rootId = ancestors.length > 0 ? ancestors[ancestors.length - 1] : id;
      const rootIndex = tree.findIndex((node) => node.id === rootId);
      if (rootIndex >= 0) {
        setPageLimit((limit) => Math.max(limit, rootIndex + 1));
      }
      window.setTimeout(() => {
        const row = document.querySelector(`[data-page-row="${id}"]`);
        row?.scrollIntoView({ block: "center" });
        setLocatedId(id);
        window.setTimeout(
          () => setLocatedId((current) => (current === id ? null : current)),
          1700,
        );
      }, 60);
    };
    window.addEventListener("shiguang:locate-page", onLocate);
    return () => window.removeEventListener("shiguang:locate-page", onLocate);
  }, [pages, tree]);
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    "workspace" | "trash" | "license" | undefined
  >(undefined);
  const [importOpen, setImportOpen] = useState(false);
  const [prefs, setPrefs] = useState({
    showBrand: true,
    showFavorites: true,
    showDaily: true,
    showTasks: true,
    showInbox: true,
    showGraph: true,
    showMarket: true,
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
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkTag, setBulkTag] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragIds, setDragIds] = useState<string[]>([]);
  const longPress = useRef<{
    timer: number;
    startX: number;
    startY: number;
    fired: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const touchDrag = useRef<{
    id: string;
    target: { id: string; mode: "before" | "after" | "inside" } | null;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    mode: "before" | "after" | "inside";
  } | null>(null);
  const [sharedWithMe, setSharedWithMe] = useState<
    Array<{
      pageId: string;
      title: string;
      icon: string | null;
      role?: "viewer" | "commenter" | "editor";
      seenAt?: string | null;
    }>
  >([]);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [workspaceMenuPosition, setWorkspaceMenuPosition] = useState({
    left: 8,
    top: 56,
  });
  const workspaceButtonRef = useRef<HTMLButtonElement>(null);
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
        showTasks: settings.showTasks,
        showInbox: settings.showInbox,
        showGraph: settings.showGraph,
        showMarket: settings.showMarket,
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
    fetch("/api/shared-with-me")
      .then((response) => (response.ok ? response.json() : { pages: [] }))
      .then(
        (data: {
          pages?: Array<{
            pageId: string;
            title: string;
            icon: string | null;
            role?: "viewer" | "commenter" | "editor";
            seenAt?: string | null;
          }>;
        }) => setSharedWithMe(data.pages ?? []),
      )
      .catch(() => setSharedWithMe([]));
  }, [pathname]);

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

  function toggleWorkspaceMenu() {
    if (workspaceMenuOpen) {
      setWorkspaceMenuOpen(false);
      return;
    }
    const rect = workspaceButtonRef.current?.getBoundingClientRect();
    setWorkspaceMenuPosition({
      left: Math.round(rect?.left ?? 8),
      top: Math.round((rect?.bottom ?? 48) + 4),
    });
    setWorkspaceMenuOpen(true);
  }

  async function chooseWorkspace(id: string) {
    setActiveId(id);
    setActiveWorkspaceId(id);
    setWorkspaceMenuOpen(false);
    try {
      const response = await fetch("/api/workspaces/active", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspaceId: id }),
      });
      if (response.ok) router.refresh();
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

  function changePageSort(next: PageSort) {
    setPageSort(next);
    applySettings({ ...loadSettings(), pageSort: next });
    setHeaderMenu(null);
  }

  function openSettings(tab?: "workspace" | "trash" | "license") {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }

  useEffect(() => {
    const onOpen = (event: Event) => {
      const tab = (event as CustomEvent<{ tab?: string }>).detail?.tab;
      if (tab !== "license" && tab !== "workspace" && tab !== "trash") return;
      setSettingsTab(tab);
      setSettingsOpen(true);
    };
    window.addEventListener("shiguang:open-settings", onOpen);
    return () => window.removeEventListener("shiguang:open-settings", onOpen);
  }, []);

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

  async function performMove(
    id: string,
    node: Node,
    mode: "before" | "after" | "inside",
    ids: string[] = [id],
  ) {
    if (id === node.id) return;
    if (isWithin(node.id, id)) return;
    if (mode === "inside") {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(node.id);
        return next;
      });
    }
    if (ids.length > 1) {
      const valid = ids.filter(
        (candidate) =>
          candidate !== node.id && !isWithin(node.id, candidate),
      );
      if (valid.length === 0) return;
      await fetch("/api/pages/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ids: valid,
          action: "move",
          parentId: mode === "inside" ? node.id : node.parentId,
        }),
      });
      setSelectMode(false);
      setSelected(new Set());
      router.refresh();
      return;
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

  async function finishDrag(
    event: React.DragEvent,
    node: Node,
    mode: "before" | "after" | "inside",
  ) {
    event.preventDefault();
    event.stopPropagation();
    const id = dragId;
    const ids = dragIds.length > 0 ? dragIds : id ? [id] : [];
    setDragId(null);
    setDragIds([]);
    setDropTarget(null);
    if (!id) return;
    await performMove(id, node, mode, ids);
  }
  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelected(new Set());
  }

  async function bulkAction(
    action: "archive" | "delete" | "tag" | "move",
    extra: Record<string, unknown> = {},
  ) {
    if (selected.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      const response = await fetch("/api/pages/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: [...selected],
          action,
          ...extra,
        }),
      });
      if (!response.ok) return;
      exitSelectMode();
      setBulkTagOpen(false);
      setBulkMoveOpen(false);
      setBulkTag("");
      router.refresh();
    } finally {
      setBulkBusy(false);
    }
  }

  async function exportSelected() {
    if (selected.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      const response = await fetch("/api/export/selected", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selected] }),
      });
      if (!response.ok) return;
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `shiguang-selected-${new Date()
        .toISOString()
        .slice(0, 10)}.zip`;
      link.click();
      URL.revokeObjectURL(url);
      exitSelectMode();
    } finally {
      setBulkBusy(false);
    }
  }

  async function archiveSelected() {
    if (selected.size === 0) return;
    const ok = await confirm({
      title: "移入回收站",
      description: `将选中的 ${selected.size} 个页面及其子页面移入回收站，可在设置中恢复。`,
      confirmLabel: "移入回收站",
      danger: true,
    });
    if (ok) await bulkAction("archive");
  }

  function beginTouchDrag(event: React.PointerEvent, node: Node) {
    if (event.pointerType !== "touch") return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick.current = true;
    const state = { id: node.id, target: null as {
      id: string;
      mode: "before" | "after" | "inside";
    } | null };
    touchDrag.current = state;
    setDragId(node.id);
    setDragIds([node.id]);
    setDropTarget(null);

    const onMove = (moveEvent: PointerEvent) => {
      moveEvent.preventDefault();
      const row = (
        document.elementFromPoint(
          moveEvent.clientX,
          moveEvent.clientY,
        ) as HTMLElement | null
      )?.closest<HTMLElement>("[data-page-row]");
      const id = row?.dataset.pageRow;
      if (!row || !id || id === node.id || isWithin(id, node.id)) {
        state.target = null;
        setDropTarget(null);
        return;
      }
      const rect = row.getBoundingClientRect();
      const ratio = (moveEvent.clientY - rect.top) / rect.height;
      const mode =
        ratio < 0.3 ? "before" : ratio > 0.7 ? "after" : "inside";
      state.target = { id, mode };
      setDropTarget({ id, mode });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      touchDrag.current = null;
      setDragId(null);
      setDragIds([]);
      setDropTarget(null);
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 300);
    };

    const onUp = () => {
      const target = state.target;
      cleanup();
      if (!target) return;
      const targetPage = pages.find((page) => page.id === target.id);
      if (targetPage) {
        void performMove(node.id, { ...targetPage, children: [] }, target.mode);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function renderNode(node: Node, depth: number) {
    const active = pathname === `/p/${node.id}`;
    const isCollapsed = collapsed.has(node.id);
    const hasChildren = node.children.length > 0;
    const dropMode = dropTarget?.id === node.id ? dropTarget.mode : null;

    return (
      <div key={node.id}>
        <div
          draggable={pageSort === "manual" && renaming?.id !== node.id}
          data-page-row={node.id}
          onPointerDown={(event) => {
            if (event.pointerType !== "touch" || selectMode) return;
            suppressClick.current = false;
            const state = {
              timer: 0,
              startX: event.clientX,
              startY: event.clientY,
              fired: false,
            };
            state.timer = window.setTimeout(() => {
              state.fired = true;
              suppressClick.current = true;
              setMovePage(node);
              window.setTimeout(() => {
                suppressClick.current = false;
              }, 700);
            }, 450);
            longPress.current = state;
          }}
          onPointerMove={(event) => {
            const state = longPress.current;
            if (!state || state.fired || event.pointerType !== "touch") return;
            if (
              Math.abs(event.clientX - state.startX) > 8 ||
              Math.abs(event.clientY - state.startY) > 8
            ) {
              window.clearTimeout(state.timer);
              longPress.current = null;
            }
          }}
          onPointerUp={() => {
            if (longPress.current) {
              window.clearTimeout(longPress.current.timer);
              longPress.current = null;
            }
          }}
          onPointerCancel={() => {
            if (longPress.current) {
              window.clearTimeout(longPress.current.timer);
              longPress.current = null;
            }
          }}
          onClickCapture={(event) => {
            if (suppressClick.current) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", node.id);
            setDragId(node.id);
            setDragIds(
              selectMode && selected.has(node.id) ? [...selected] : [node.id],
            );
            setDropTarget(null);
          }}
          onDragEnd={() => {
            setDragId(null);
            setDragIds([]);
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
              ? "bg-accent-soft font-medium text-accent"
              : "text-muted hover:bg-hover hover:text-ink",
            dragIds.includes(node.id) && "is-dragging",
            dropMode === "before" && "drop-before",
            dropMode === "after" && "drop-after",
            dropMode === "inside" && "drop-inside",
            locatedId === node.id && "is-located",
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
          ) : selectMode ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => toggleSelected(node.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  toggleSelected(node.id);
                }
              }}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-[3px]"
            >
              <span onClick={(event) => event.stopPropagation()}>
                <Checkbox
                  checked={selected.has(node.id)}
                  onChange={() => toggleSelected(node.id)}
                  label={`选择 ${node.title.trim() || "未命名"}`}
                />
              </span>
              <span className="flex w-[20px] shrink-0 items-center justify-center">
                <PageIcon icon={node.icon} size={18} />
              </span>
              <span className="truncate">{node.title.trim() || "未命名"}</span>
              {node.locked && (
                <Lock
                  size={15}
                  className="shrink-0 text-muted"
                  aria-label="已锁定"
                />
              )}
            </div>
          ) : (
            <Link
              href={`/p/${node.id}`}
              onClick={onNavigate}
              onPointerEnter={preloadPageView}
              onFocus={preloadPageView}
              draggable={false}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-[3px]"
            >
              <span className="flex w-[20px] shrink-0 items-center justify-center">
                <PageIcon icon={node.icon} size={18} />
              </span>
              <span className="truncate">{node.title.trim() || "未命名"}</span>
              {node.locked && (
                <Lock
                  size={15}
                  className="shrink-0 text-muted"
                  aria-label="已锁定"
                />
              )}
            </Link>
          )}
          {!selectMode && (
            <>
              <button
                type="button"
                onPointerDown={(event) => beginTouchDrag(event, node)}
                onClick={(event) => event.preventDefault()}
                className="sidebar-grip flex h-6 w-5 shrink-0 items-center justify-center rounded text-faint md:hidden"
                style={{ touchAction: "none" }}
                aria-label="拖动页面"
                title="按住拖动排序"
              >
                <DotsSixVertical size={16} />
              </button>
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
            </>
          )}
        </div>
        {hasChildren && !isCollapsed && (
          <div>
            {node.children
              .slice(0, childLimits[node.id] ?? 40)
              .map((child) => renderNode(child, depth + 1))}
            {node.children.length > (childLimits[node.id] ?? 40) && (
              <button
                type="button"
                onClick={() =>
                  setChildLimits((current) => ({
                    ...current,
                    [node.id]: (current[node.id] ?? 40) + 40,
                  }))
                }
                className="mt-0.5 flex h-7 w-full items-center rounded-[var(--lm-radius-control)] pr-1 text-[11.5px] text-faint transition-colors hover:bg-hover hover:text-muted"
                style={{ paddingLeft: (depth + 1) * 12 + 26 }}
              >
                显示更多（剩余{" "}
                {node.children.length - (childLimits[node.id] ?? 40)}）
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <aside
      className="flex h-full w-full shrink-0 flex-col border-r border-line bg-surface"
      style={width ? { width } : undefined}
    >
                  <div className="relative px-1.5 pb-1 pt-1">
        <div className="flex items-center gap-1">
          <button
            ref={workspaceButtonRef}
            type="button"
            onClick={toggleWorkspaceMenu}
            aria-label="切换工作空间"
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
            onClick={() => openSettings()}
            className="ghost-btn h-8 w-8 shrink-0 justify-center p-0"
            aria-label="设置"
            title="设置"
          >
            <GearSix size={18} />
          </button>
        </div>

        {workspaceMenuOpen &&
          typeof document !== "undefined" &&
          createPortal(
            <>
              <div
                className="fixed inset-0"
                style={{ zIndex: 80 }}
                onMouseDown={() => setWorkspaceMenuOpen(false)}
              />
              <div
                className="lm-popover fixed w-[250px] overflow-y-auto"
                style={{
                  zIndex: 81,
                  left: workspaceMenuPosition.left,
                  top: workspaceMenuPosition.top,
                  maxHeight: `calc(100dvh - ${workspaceMenuPosition.top + 12}px)`,
                }}
              >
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
                    openSettings("workspace");
                  }}
                  className="lm-popover-item"
                >
                  <GearSix size={18} />
                  管理工作空间…
                </button>
              </div>
            </>,
            document.body,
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
            active={dailyActive}
            onNavigate={onNavigate}
          />
        )}
        {prefs.showTasks && (
          <NavItem
            href="/tasks"
            icon={<CheckSquare size={18} />}
            label="待办"
            active={pathname === "/tasks"}
            onNavigate={onNavigate}
          />
        )}
        {prefs.showInbox && (
          <NavItem
            href="/inbox"
            icon={<Archive size={18} />}
            label="收集箱"
            active={pathname === "/inbox"}
            onNavigate={onNavigate}
          />
        )}
        {prefs.showGraph && (
          <NavItem
            href="/graph"
            icon={<ShareNetwork size={18} />}
            label="知识图谱"
            active={pathname === "/graph"}
            onNavigate={onNavigate}
          />
        )}
        {prefs.showMarket && (
          <NavItem
            href="/market"
            icon={<Puzzle size={18} />}
            label="模板市场"
            active={pathname === "/market"}
            onNavigate={onNavigate}
          />
        )}
      </div>

      <LocalDrafts />

      {prefs.showFavorites && favorites.length > 0 && (
        <div className="mt-3 px-2">
          <p className="px-2 pb-1 text-[11px] font-medium text-faint">收藏</p>
          {favorites.map((page) => (
            <Link
              key={page.id}
              href={`/p/${page.id}`}
              onClick={onNavigate}
              onPointerEnter={preloadPageView}
              onFocus={preloadPageView}
              className={cn(
                "sidebar-row flex h-[28px] items-center gap-2 rounded-[var(--lm-radius-control)] px-2 text-[14px] transition-colors",
                pathname === `/p/${page.id}`
                  ? "bg-accent-soft font-medium text-accent"
                  : "text-muted hover:bg-hover hover:text-ink",
              )}
            >
              <Star size={14} className="shrink-0 fill-current text-accent" />
              <span className="truncate">{page.title.trim() || "未命名"}</span>
            </Link>
          ))}
        </div>
      )}

      {sharedWithMe.length > 0 && (
        <div className="mt-3 px-2">
          <div className="flex items-center gap-1.5 px-2 pb-1">
            <p className="text-[11px] font-medium text-faint">与我分享</p>
            {sharedWithMe.some((page) => !page.seenAt) && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-soft px-1 text-[10px] font-medium text-accent">
                {sharedWithMe.filter((page) => !page.seenAt).length}
              </span>
            )}
          </div>
          {sharedWithMe.map((page) => (
            <Link
              key={page.pageId}
              href={
                page.role === "editor"
                  ? `/p/${page.pageId}`
                  : `/shared/${page.pageId}`
              }
              onClick={onNavigate}
              className={cn(
                "sidebar-row flex h-[28px] items-center gap-2 rounded-[var(--lm-radius-control)] px-2 text-[14px] transition-colors",
                pathname ===
                  (page.role === "editor"
                    ? `/p/${page.pageId}`
                    : `/shared/${page.pageId}`)
                  ? "bg-accent-soft font-medium text-accent"
                  : !page.seenAt
                    ? "font-medium text-ink hover:bg-hover"
                    : "text-muted hover:bg-hover hover:text-ink",
              )}
            >
              <PageIcon icon={page.icon} size={15} className="text-faint" />
              {!page.seenAt && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                />
              )}
              <span className="min-w-0 flex-1 truncate">
                {page.title.trim() || "未命名"}
              </span>
              {page.role && page.role !== "viewer" && (
                <span className="shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[10px] text-faint">
                  {page.role === "editor" ? "可编辑" : "可评论"}
                </span>
              )}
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
          <div className="flex flex-wrap gap-1 px-1">
            {sidebarTags.slice(0, 6).map((tag) => (
              <Link
                key={tag}
                href={`/tags/${encodeURIComponent(tag)}`}
                onClick={onNavigate}
                className={cn(
                  "tag-chip inline-flex h-6 max-w-[112px] items-center truncate rounded-full border px-2 text-[11px] transition-colors",
                  tagColorClass(tag),
                )}
              >
                #{tag}
              </Link>
            ))}
            {sidebarTags.length > 6 && (
              <Link
                href="/tags"
                onClick={onNavigate}
                className="inline-flex h-6 items-center rounded-full border border-line px-2 text-[10.5px] text-faint transition-colors hover:text-ink"
              >
                +{sidebarTags.length - 6}
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between px-3 pb-1">
        <span className="text-[11px] font-medium text-faint">页面</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!currentPage}
            onClick={() => {
              if (!currentPage) return;
              window.dispatchEvent(
                new CustomEvent("shiguang:locate-page", {
                  detail: { id: currentPage.id },
                }),
              );
            }}
            className="flex h-5 w-5 items-center justify-center rounded text-faint transition hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            aria-label="定位当前页面"
            title="定位当前页面"
          >
            <Target size={15} />
          </button>
          <button
            type="button"
            disabled={!canExpand}
            onClick={() => setCollapsed(new Set())}
            className="flex h-5 w-5 items-center justify-center rounded text-faint transition hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            aria-label="全部展开"
            title="全部展开"
          >
            <ChevronsUpDown size={15} />
          </button>
          <button
            type="button"
            disabled={!canCollapse}
            onClick={() => setCollapsed(new Set(expandableIds))}
            className="flex h-5 w-5 items-center justify-center rounded text-faint transition hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            aria-label="全部折叠"
            title="全部折叠"
          >
            <ChevronsDownUp size={15} />
          </button>
          <button
            ref={moreButtonRef}
            type="button"
            onClick={(event) => {
              if (headerMenu) {
                setHeaderMenu(null);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              setHeaderMenu({
                left: Math.max(
                  8,
                  Math.min(
                    rect.right - HEADER_MENU_WIDTH,
                    window.innerWidth - HEADER_MENU_WIDTH - 8,
                  ),
                ),
                top: Math.max(
                  8,
                  Math.min(
                    rect.bottom + 4,
                    window.innerHeight - HEADER_MENU_HEIGHT,
                  ),
                ),
              });
            }}
            aria-haspopup="menu"
            aria-expanded={Boolean(headerMenu)}
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded text-faint transition hover:bg-hover hover:text-ink",
              headerMenu && "bg-hover text-ink",
            )}
            aria-label="更多页面操作"
            title="更多"
          >
            <MoreVertical size={16} />
          </button>
        </div>
      </div>

      {headerMenu &&
        createPortal(
          <div
            ref={headerMenuRef}
            role="menu"
            aria-label="页面操作"
            className="lm-popover"
            style={{
              position: "fixed",
              left: headerMenu.left,
              top: headerMenu.top,
              width: HEADER_MENU_WIDTH,
              minWidth: HEADER_MENU_WIDTH,
            }}
          >
            <p className="lm-popover-heading">页面</p>
            <button
              type="button"
              role="menuitem"
              className="lm-popover-item"
              onClick={() => {
                setHeaderMenu(null);
                void createPage(null);
              }}
            >
              <span className="lm-popover-icon">
                <Plus size={16} />
              </span>
              <span className="lm-popover-label">新建页面</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="lm-popover-item"
              onClick={() => {
                setHeaderMenu(null);
                setSelectMode((value) => !value);
                setSelected(new Set());
              }}
            >
              <span className="lm-popover-icon">
                <CheckSquare size={16} />
              </span>
              <span className="lm-popover-label">
                {selectMode ? "退出多选" : "多选页面"}
              </span>
            </button>
            <div className="lm-popover-sep" />
            <button
              type="button"
              role="menuitem"
              className="lm-popover-item"
              onClick={() => {
                setHeaderMenu(null);
                setImportOpen(true);
              }}
            >
              <span className="lm-popover-icon">
                <Upload size={16} />
              </span>
              <span className="lm-popover-label">导入文件</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="lm-popover-item"
              onClick={() => {
                setHeaderMenu(null);
                openSettings("trash");
              }}
            >
              <span className="lm-popover-icon">
                <Trash size={16} />
              </span>
              <span className="lm-popover-label">回收站</span>
            </button>
            <div className="lm-popover-sep" />
            <p className="lm-popover-heading">排序方式</p>
            {PAGE_SORT_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={pageSort === option.value}
                  className="lm-popover-item"
                  onClick={() => changePageSort(option.value)}
                >
                  <span className="lm-popover-icon">
                    <Icon size={16} />
                  </span>
                  <span className="lm-popover-label">{option.label}</span>
                  {pageSort === option.value && (
                    <Check size={14} className="text-muted" />
                  )}
                </button>
              );
            })}
            {pageSort !== "manual" && (
              <p className="px-2.5 pb-1 pt-0.5 text-[11px] text-faint">
                切回手动排序后可拖拽调整
              </p>
            )}
          </div>,
          document.body,
        )}

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {tree.length === 0 ? (
          <NewPageButton
            iconSize={16}
            className="mt-1 w-full justify-center rounded-md border border-dashed border-line-strong px-3 py-6 text-[12.5px] text-faint transition-colors hover:border-accent hover:text-accent"
          />
        ) : (
          <>
            {visibleTree.map((node) => renderNode(node, 0))}
            {tree.length > pageLimit && (
              <button
                type="button"
                onClick={() => setPageLimit((count) => count + 80)}
                className="mt-1 flex h-8 w-full items-center justify-center rounded-[var(--lm-radius-control)] text-[12px] text-faint transition-colors hover:bg-hover hover:text-muted"
              >
                显示更多页面（剩余 {tree.length - pageLimit}）
              </button>
            )}
          </>
        )}
      </nav>

      {selectMode && (
        <div className="mx-2 mb-2 rounded-[var(--lm-radius-control)] border border-line bg-surface p-2 shadow-[0_1px_2px_rgba(15,15,15,0.03)]">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[11.5px] text-muted">
              已选 {selected.size} 项
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setSelected(
                    selected.size === scopedPages.length
                      ? new Set()
                      : new Set(scopedPages.map((page) => page.id)),
                  )
                }
                className="rounded px-1.5 py-0.5 text-[11px] text-faint transition-colors hover:bg-hover hover:text-ink"
              >
                {selected.size === scopedPages.length ? "清除" : "全选"}
              </button>
              <button
                type="button"
                onClick={exitSelectMode}
                className="rounded px-1.5 py-0.5 text-[11px] text-faint transition-colors hover:bg-hover hover:text-ink"
              >
                完成
              </button>
            </div>
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={() => setBulkMoveOpen(true)}
              className="flex h-7 items-center justify-center gap-1 rounded-[var(--lm-radius-control)] border border-line text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-40"
            >
              <ArrowUp size={13} />
              移动
            </button>
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={() => setBulkTagOpen(true)}
              className="flex h-7 items-center justify-center gap-1 rounded-[var(--lm-radius-control)] border border-line text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-40"
            >
              <Type size={13} />
              标签
            </button>
            <button
              type="button"
              disabled={selected.size === 0 || bulkBusy}
              onClick={() => void exportSelected()}
              className="flex h-7 items-center justify-center gap-1 rounded-[var(--lm-radius-control)] border border-line text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-40"
            >
              <Download size={13} />
              导出
            </button>
            <button
              type="button"
              disabled={selected.size === 0 || bulkBusy}
              onClick={() => void archiveSelected()}
              className="flex h-7 items-center justify-center gap-1 rounded-[var(--lm-radius-control)] border border-danger/30 text-[11.5px] text-danger transition-colors hover:bg-danger/10 disabled:opacity-40"
            >
              <Trash size={13} />
              移除
            </button>
          </div>
        </div>
      )}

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
                  menu.page.pinned ? "fill-current text-accent" : undefined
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

      <PagePicker
        open={bulkMoveOpen}
        title="批量移动到"
        onClose={() => setBulkMoveOpen(false)}
        onSelect={(target) => {
          void bulkAction("move", { parentId: target.id });
        }}
        onRoot={() => {
          void bulkAction("move", { parentId: null });
        }}
      />

      <Modal
        open={bulkTagOpen}
        onClose={() => setBulkTagOpen(false)}
        title="批量添加标签"
        width={380}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (bulkTag.trim()) void bulkAction("tag", { tag: bulkTag });
          }}
        >
          <p className="mb-2 text-[12px] text-faint">
            将给选中的 {selected.size} 个页面添加同一个标签。
          </p>
          <input
            autoFocus
            value={bulkTag}
            onChange={(event) => setBulkTag(event.target.value)}
            placeholder="输入标签名"
            className="lm-field h-9 w-full px-3 text-[13px] outline-none"
          />
          {sidebarTags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {sidebarTags.slice(0, 8).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setBulkTag(tag)}
                  className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-accent hover:text-accent"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setBulkTagOpen(false)}
              className="h-8 rounded-[var(--lm-radius-control)] px-3 text-[12px] text-faint transition-colors hover:bg-hover hover:text-ink"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!bulkTag.trim() || bulkBusy}
              className="h-8 rounded-[var(--lm-radius-control)] bg-accent px-3 text-[12px] font-medium lm-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {bulkBusy ? "添加中…" : "添加标签"}
            </button>
          </div>
        </form>
      </Modal>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsTab(undefined);
        }}
        dbPath={dbPath}
        initialTab={settingsTab}
      />

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="导入文件"
        width={460}
      >
        <div className="flex flex-col gap-3">
          <p className="text-[12.5px] text-muted">
            支持 Markdown、HTML 与 JSON，导入后会生成新页面。
          </p>
          <ImportMarkdown onDone={() => setImportOpen(false)} />
        </div>
      </Modal>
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
      aria-current={active ? "page" : undefined}
      className={cn(
        "sidebar-row flex h-[28px] items-center gap-2 rounded-[var(--lm-radius-control)] px-2 text-[14px] transition-colors",
        active
          ? "bg-accent-soft font-medium text-accent"
          : "text-muted hover:bg-hover hover:text-ink",
      )}
    >
      <span
        className={cn(
          "flex w-[20px] shrink-0 items-center justify-center",
          active ? "text-accent" : "text-faint",
        )}
      >
        {icon}
      </span>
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