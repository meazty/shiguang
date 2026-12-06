"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import {
  defaultBlockSpecs,
  type Block as DefaultBlock,
  type PartialBlock,
} from "@blocknote/core";
import { BlockNoteViewRaw as BlockNoteView } from "@blocknote/react";
import { zh } from "@blocknote/core/locales";
import {
  getMathSlashMenuItems,
  locales as mathLocales,
} from "@blocknote/math-block";
import {
  FormattingToolbarController,
  SuggestionMenuController,
  getDefaultReactSlashMenuItems,
  useCreateBlockNote,
  useEditorChange,
} from "@blocknote/react";
import { LumenSlashMenu } from "@/components/editor/slash-menu";
import { LumenFormattingToolbar } from "@/components/editor/formatting-toolbar";
import { schema } from "@/components/editor/schema";
import { codeHighlightExtension, repaintCodeHighlight } from "@/components/editor/code-highlight";
import { BlockHandle } from "@/components/editor/block-handle";
import { CodeBlockTools } from "@/components/editor/code-tools";
import { HtmlImportDialog } from "@/components/editor/html-dialog";
import { ImageTools } from "@/components/editor/image-tools";
import { FileTools } from "@/components/editor/file-tools";
import { FileDownloadActions } from "@/components/editor/file-download-actions";
import { TableTools } from "@/components/editor/table-tools";
import { repairMarkdownBlocks } from "@/components/editor/markdown-fix";
import { PageIcon } from "@/components/page-icon";
import { PageIconGlyph } from "@/components/page-icon-glyph";
import { PageOutline } from "@/components/page/page-outline";
import { BackToTop } from "@/components/page/back-to-top";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import {
  Bell,
  ChatCircle,
  CheckSquare,
  Language,
  ArrowUp,
  Clock,
  ClockCounterClockwise,
  Columns as ColumnsIcon,
  Code,
  Copy,
  DotsThree,
  Download,
  FileText,
  Formula,
  Fullscreen,
  Image as ImageIcon,
  Info,
  Lightbulb,
  Lock,
  LinkSimple,
  Locate,
  MagnifyingGlass,
  MessageSquare,
  Palette,
  Plus,
  ShareNetwork,
  Sitemap,
  Smiley,
  Sparkles,
  Star,
  TextAa,
  Trash,
} from "@/components/ui/icons";
import { blocksToMarkdown, downloadMarkdown } from "@/lib/markdown";
import { DEFAULT_MERMAID_CODE } from "@/lib/mermaid-render";
import { loadSettings } from "@/lib/settings";
import {
  clearOfflineDraft,
  flushOfflineDrafts,
  loadOfflineDraft,
  saveOfflineDraft,
} from "@/lib/offline-drafts";
import { formatDateTime, formatNumber } from "@/lib/format";
import { saveRetryDelay } from "@/lib/save-retry";
import { shouldPullRemoteSync } from "@/lib/remote-sync";
import type { PresenceCursor } from "@/lib/presence";

import { CommentsPanel } from "@/components/page/comments-panel";
import { useInlineCommentMarks } from "@/components/comment-marks";
import { selectComment } from "@/components/share/comment-anchor";
import { ReminderDialog } from "@/components/notifications";
import { BreadcrumbMenu } from "@/components/page/breadcrumb-menu";
import { PresenceAvatars } from "@/components/page/presence-avatars";
import { PageTags } from "@/components/page/page-tags";
import { PageTabStrip, usePageTabs } from "@/components/page/page-tabs";
import { useSidebarVisibility } from "@/components/sidebar-visibility";
import { PageFind } from "@/components/page/page-find";
import { PageLockDialog } from "@/components/page/page-lock-dialog";
import { AskPage } from "@/components/page/ask-page";
import {
  AIActionDialog,
  type AIAction,
  type AIActionKind,
} from "@/components/editor/ai-action-dialog";
import { ShareDialog } from "@/components/page/share-dialog";
import { VersionsDialog } from "@/components/page/versions-dialog";
import { SaveTemplateDialog } from "@/components/page/save-template-dialog";
import {
  COVERS,
  CoverPicker,
  coverStyle,
  isImageCover,
  IconPicker,
  ImagePicker,
  PagePicker,
} from "@/components/page/pickers";
import type { Backlink, Page } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import { cachePageForOfflineSearch } from "@/lib/offline-search";
import {
  canQueueOffline,
  fileToDataUrl,
  flushOfflineAssets,
  INLINE_OFFLINE_LIMIT,
  notifyOfflineAssetQueued,
  prepareDocForSave,
  queueOfflineAsset,
  resolveOfflinePlaceholder,
} from "@/lib/offline-assets";


/** Upload an image next to the database and return the URL to embed. */
async function uploadImage(file: File): Promise<string> {
  try {
    const body = new FormData();
    body.append("file", file);
    const response = await fetch("/api/upload", { method: "POST", body });
    const payload = (await response.json().catch(() => null)) as
      | { url?: string; error?: string }
      | null;
    if (!response.ok || !payload?.url) {
      throw new Error(payload?.error ?? "图片上传失败");
    }
    return payload.url;
  } catch (error) {
    if (!canQueueOffline(file)) throw error;
    const dataUrl = await fileToDataUrl(file);
    const queued = await queueOfflineAsset(dataUrl, file.name, file.type);
    notifyOfflineAssetQueued({
      dataUrl,
      placeholder: queued.placeholder,
      fileName: file.name,
    });
    return file.size <= INLINE_OFFLINE_LIMIT
      ? dataUrl
      : queued.placeholder;
  }
}

function documentPlainText(value: unknown): string {
  if (Array.isArray(value)) return value.map(documentPlainText).join(" ");
  if (!value || typeof value !== "object") return "";
  const node = value as {
    text?: unknown;
    content?: unknown;
    children?: unknown;
    props?: { caption?: unknown; rows?: unknown };
  };
  const parts: string[] = [];
  if (typeof node.text === "string") parts.push(node.text);
  if (typeof node.props?.caption === "string") parts.push(node.props.caption);
  if (Array.isArray(node.props?.rows)) {
    parts.push(documentPlainText(node.props.rows));
  }
  if (Array.isArray(node.content)) parts.push(documentPlainText(node.content));
  if (Array.isArray(node.children)) parts.push(documentPlainText(node.children));
  return parts.join(" ");
}

function plainText(block: { content: unknown }): string {
  const content = block.content as unknown;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((item) =>
        item && typeof item === "object" && "text" in item
          ? String((item as { text?: string }).text ?? "")
          : "",
      )
      .join("");
  }
  return "";
}

type SaveStatus = "saved" | "saving" | "dirty" | "offline" | "error" | "conflict";

export type PageViewData = {
  page: Page;
  doc: string | null;
  docLazy?: boolean;
  docUpdatedAt?: string | null;
  ancestors: Page[];
  backlinks: Backlink[];
  openComments: number;
};

/**
 * Older saves stored table rows as { cells: [...] } instead of a plain array,
 * which crashes BlockNote on load. Repair on the way in, and drop tables that
 * end up with no usable rows so one bad block cannot blank the whole page.
 */
const pendingHtmlEmbeds = new Map<
  string,
  { html: string; width: number; height: number }
>();

const pendingWhiteboards = new Map<
  string,
  { scene: string; width: number; height: number }
>();

const pendingDatabases = new Map<string, { databaseId: string }>();

function normalizeBlocks(blocks: unknown[]): PartialBlock[] {
  return blocks
    .map((block) => {
      if (!block || typeof block !== "object") return block;
      const record = block as Record<string, unknown>;
      if (record.type === "htmlEmbed") {
        const props = (record.props ?? {}) as Record<string, unknown>;
        const html = String(props.html ?? "");
        const id = String(record.id ?? "");
        if (id) {
          pendingHtmlEmbeds.set(id, {
            html,
            width: Number(props.width ?? 0),
            height: Number(props.height ?? 260),
          });
        }
        return {
          id: record.id,
          type: "codeBlock",
          props: { language: "html" },
          content: [
            {
              type: "text",
              text: "正在加载 HTML…",
              styles: { italic: true },
            },
          ],
          children: [],
        };
      }
      if (record.type === "database") {
        const props = (record.props ?? {}) as Record<string, unknown>;
        const id = String(record.id ?? "");
        if (id) {
          pendingDatabases.set(id, {
            databaseId: String(props.databaseId ?? ""),
          });
        }
        return {
          id: record.id,
          type: "codeBlock",
          props: { language: "text" },
          content: [
            {
              type: "text",
              text: "正在加载数据表格…",
              styles: { italic: true },
            },
          ],
          children: [],
        };
      }
      if (record.type === "whiteboard") {
        const props = (record.props ?? {}) as Record<string, unknown>;
        const id = String(record.id ?? "");
        if (id) {
          pendingWhiteboards.set(id, {
            scene: String(props.scene ?? ""),
            width: Number(props.width ?? 0),
            height: Number(props.height ?? 420),
          });
        }
        return {
          id: record.id,
          type: "codeBlock",
          props: { language: "text" },
          content: [
            {
              type: "text",
              text: "正在加载画板…",
              styles: { italic: true },
            },
          ],
          children: [],
        };
      }
      const content = record.content as
        | { type?: string; rows?: unknown[] }
        | null
        | undefined;
      if (record.type !== "table" || !content || !Array.isArray(content.rows)) {
        return record;
      }
      // BlockNote 0.57 stores rows as { cells: [...] }; older saves used a
      // bare array. Normalise towards the object shape.
      const rows = content.rows.map((row) => {
        if (Array.isArray(row)) return { cells: row };
        const cells = (row as { cells?: unknown } | null)?.cells;
        return { cells: Array.isArray(cells) ? cells : [] };
      });
      return { ...record, content: { ...content, rows } };
    })
    .filter((block) => {
      const record = block as Record<string, unknown>;
      const content = record?.content as { rows?: unknown[] } | undefined;
      if (record?.type !== "table") return true;
      const rows = (content?.rows ?? []) as Array<{ cells?: unknown[] }>;
      if (!rows.length) return false;
      const cellEmpty = (cell: unknown) => {
        if (Array.isArray(cell)) return cell.length === 0;
        const content = (cell as { content?: unknown } | null)?.content;
        return !Array.isArray(content) || content.length === 0;
      };
      const empty = rows.every((row) => (row.cells ?? []).every(cellEmpty));
      return !empty;
    }) as PartialBlock[];
}

const KNOWN_BLOCK_TYPES = new Set<string>([
  ...Object.keys(defaultBlockSpecs),
  "callout",
  "toggle",
  "columns",
  "column",
  "whiteboard",
  "database",
  "mermaid",
  "mathBlock",
]);

/** Drop blocks whose type is not in the schema (e.g. leftovers from a probe). */
function pruneUnknownBlocks(blocks: unknown[]): unknown[] {
  return blocks
    .filter((block) => block && typeof block === "object")
    .map((block) => {
      const record = block as Record<string, unknown>;
      const children = Array.isArray(record.children)
        ? pruneUnknownBlocks(record.children)
        : record.children;
      return { ...record, children };
    })
    .filter((block) => {
      const type = (block as Record<string, unknown>).type;
      return typeof type === "string" && KNOWN_BLOCK_TYPES.has(type);
    });
}
function splitOversizedParagraphs(blocks: unknown[]): unknown[] {
  return blocks.flatMap((block) => {
    const record = block as Record<string, unknown>;
    if (record?.type !== "paragraph" || !Array.isArray(record.content)) {
      return [block];
    }
    const inline = record.content as Array<Record<string, unknown>>;
    if (inline.length !== 1 || inline[0]?.type !== "text") return [block];
    const text = String(inline[0].text ?? "");
    if (text.length <= 20000) return [block];
    const chunks: string[] = [];
    let rest = text;
    while (rest.length > 8000) {
      const space = rest.lastIndexOf(" ", 8000);
      const punctuation = Math.max(
        rest.lastIndexOf("。", 8000),
        rest.lastIndexOf("，", 8000),
      );
      const cut = Math.max(space, punctuation, 6000) + 1;
      chunks.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest) chunks.push(rest);
    return chunks.map((chunk, index) => ({
      ...record,
      id: index === 0 ? record.id : crypto.randomUUID(),
      content: [{ ...inline[0], text: chunk }],
    }));
  });
}

function parseDoc(doc: string | null): PartialBlock[] | undefined {
  if (!doc) return undefined;
  try {
    const parsed = JSON.parse(doc) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return splitOversizedParagraphs(
        pruneUnknownBlocks(normalizeBlocks(parsed)),
      ) as PartialBlock[];
    }
  } catch {
    /* corrupt doc: start empty */
  }
  return undefined;
}

function blockText(block: unknown): string {
  const parts: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const n = node as { text?: string; content?: unknown; children?: unknown };
    if (typeof n.text === "string") parts.push(n.text);
    if (Array.isArray(n.content)) n.content.forEach(walk);
    if (Array.isArray(n.children)) n.children.forEach(walk);
  };
  walk(block);
  return parts.join(" ").trim();
}

function documentStats(blocks: unknown): { chars: number; words: number } {
  let text = "";
  const walk = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== "object") return;
    const n = node as { text?: string; content?: unknown; children?: unknown };
    if (typeof n.text === "string") text += n.text;
    const content = n.content;
    if (Array.isArray(content)) {
      content.forEach(walk);
    } else if (content && typeof content === "object") {
      // Table blocks hold { rows: [{ cells: [...] }] } instead of inline content.
      const rows = (content as { rows?: unknown }).rows;
      if (Array.isArray(rows)) {
        rows.forEach((row) => {
          const cells = (row as { cells?: unknown } | null)?.cells;
          if (Array.isArray(cells)) cells.forEach(walk);
        });
      }
    }
    if (Array.isArray(n.children)) n.children.forEach(walk);
  };
  walk(blocks);
  const clean = text.replace(/\s+/g, "");
  const cjk = (clean.match(/[\u4e00-\u9fa5]/g) ?? []).length;
  const latin = (text.match(/[a-zA-Z0-9]+/g) ?? []).length;
  return { chars: clean.length, words: cjk + latin };
}

function collectEmbeddedData(doc: string | null) {
  if (!doc) return;
  try {
    const walk = (items: unknown) => {
      if (!Array.isArray(items)) return;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const record = raw as Record<string, unknown>;
        const props = (record.props ?? {}) as Record<string, unknown>;
        const id = String(record.id ?? "");
        if (id && record.type === "htmlEmbed") {
          pendingHtmlEmbeds.set(id, {
            html: String(props.html ?? ""),
            width: Number(props.width ?? 0),
            height: Number(props.height ?? 260),
          });
        }
        if (id && record.type === "whiteboard") {
          pendingWhiteboards.set(id, {
            scene: String(props.scene ?? ""),
            width: Number(props.width ?? 0),
            height: Number(props.height ?? 420),
          });
        }
        if (id && record.type === "database") {
          pendingDatabases.set(id, {
            databaseId: String(props.databaseId ?? ""),
          });
        }
        walk(record.children);
      }
    };
    walk(JSON.parse(doc));
  } catch {
    /* ignore malformed docs */
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (char) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
    };
    return map[char] ?? char;
  });
}

export function PageView({ data }: { data: PageViewData }) {
  const { page, ancestors, backlinks } = data;
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightBlockId = searchParams.get("highlight");
  const focusCommentId = searchParams.get("comment");

  const [title, setTitle] = useState(page.title);
  const [tags, setTags] = useState(page.tags ?? []);
  const [findOpen, setFindOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [icon, setIcon] = useState(page.icon);
  const sidebar = useSidebarVisibility();
  const {
    tabs: pageTabs,
    closeTab: closePageTab,
    closeOthers: closeOtherPageTabs,
    closeRight: closeRightPageTabs,
    closeAll: closeAllPageTabs,
  } = usePageTabs({
    pageId: page.id,
    title,
    icon,
  });
  function locateInSidebar() {
    if (sidebar.hidden) sidebar.toggle();
    window.setTimeout(
      () =>
        window.dispatchEvent(
          new CustomEvent("shiguang:locate-page", {
            detail: { id: page.id },
          }),
        ),
      sidebar.hidden ? 220 : 0,
    );
  }
  const [cover, setCover] = useState(page.cover);
  const [coverY, setCoverY] = useState(page.coverY ?? 50);
  const coverDrag = useRef<{
    startY: number;
    startPos: number;
    height: number;
  } | null>(null);
  const [pinned, setPinned] = useState(page.pinned);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [conflict, setConflict] = useState(false);
  const [mergeNotice, setMergeNotice] = useState(0);
  const [remoteSyncNotice, setRemoteSyncNotice] = useState(false);
  const [localCursor, setLocalCursor] = useState<PresenceCursor | null>(null);
  const conflictNotice = useRef<string | null>(null);
  const [dark, setDark] = useState(false);
  const [stats, setStats] = useState(() => documentStats(parseDoc(data.doc)));
  const [showStats, setShowStats] = useState(true);

  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [offlineAssetNotice, setOfflineAssetNotice] = useState<string | null>(
    null,
  );
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [htmlEmbedId, setHtmlEmbedId] = useState<string | null>(null);
  const [htmlDialogOpen, setHtmlDialogOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(Boolean(focusCommentId));
  useEffect(() => {
    if (focusCommentId) setCommentsOpen(true);
  }, [focusCommentId]);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [morePosition, setMorePosition] = useState({ top: 52, right: 16 });
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMoreRef = useRef<HTMLButtonElement>(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [navPages, setNavPages] = useState<Page[]>([]);
  const allTags = useMemo(
    () =>
      Array.from(
        new Set([
          ...navPages.flatMap((item) => item.tags ?? []),
          ...tags,
        ]),
      ).sort((a, b) => a.localeCompare(b, "zh-CN")),
    [navPages, tags],
  );
  const [aiReady, setAIReady] = useState(false);
  const [aiAction, setAIAction] = useState<AIAction | null>(null);
  const [aiBlockId, setAIBlockId] = useState<string | null>(null);
  const [aiSelectedText, setAISelectedText] = useState("");
  const [moreQuery, setMoreQuery] = useState("");
  const [anchor, setAnchor] = useState<{ blockId: string | null; text: string } | null>(
    null,
  );

  const editor = useCreateBlockNote({
    schema,
    extensions: [codeHighlightExtension],
    uploadFile: uploadImage,
    initialContent: parseDoc(data.doc),
    dictionary: {
      ...zh,
      math: mathLocales.zh,
      placeholders: {
        ...zh.placeholders,
        default: "输入文字，或按 / 唤起命令…",
      },
    },
  });

  useEffect(() => {
    collectEmbeddedData(data.doc);
  }, [data.doc]);

  useEffect(() => {
    void import("@excalidraw/excalidraw").catch(() => undefined);
  }, []);

  useEffect(() => {
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      const htmlBlocks = editor.document.filter((block) => {
        if (block.type !== "codeBlock") return false;
        const props = block.props as { language?: string };
        return props.language === "html";
      });
      for (const block of htmlBlocks) {
        const content = block.content as Array<{ text?: string }> | undefined;
        const raw = Array.isArray(content)
          ? content.map((item) => item.text ?? "").join("")
          : "";
        let key = block.id;
        let stored = pendingHtmlEmbeds.get(key);
        if (!stored && raw.trim() === "正在加载 HTML…") {
          const first = pendingHtmlEmbeds.entries().next().value as
            | [string, { html: string; width: number; height: number }]
            | undefined;
          if (first) {
            key = first[0];
            stored = first[1];
          }
        }
        const html = stored?.html ?? raw;
        if (stored !== undefined) pendingHtmlEmbeds.delete(key);
        if (html.trim() && html.trim() !== "正在加载 HTML…") {
          editor.replaceBlocks(
            [block.id],
            [
              {
                type: "htmlEmbed",
                props: {
                  html,
                  width: stored?.width ?? 0,
                  height: stored?.height ?? 260,
                },
              },
            ] as never,
          );
        }
      }
      const whiteboardBlocks = editor.document.filter((block) => {
        if (block.type !== "codeBlock") return false;
        const content = block.content as Array<{ text?: string }> | undefined;
        const text = Array.isArray(content)
          ? content.map((item) => item.text ?? "").join("")
          : "";
        return text.includes("正在加载画板");
      });
      for (const block of whiteboardBlocks) {
        let key = block.id;
        let stored = pendingWhiteboards.get(key);
        if (!stored) {
          const first = pendingWhiteboards.entries().next().value as
            | [string, { scene: string; width: number; height: number }]
            | undefined;
          if (first) {
            key = first[0];
            stored = first[1];
          }
        }
        if (!stored) continue;
        pendingWhiteboards.delete(key);
        editor.replaceBlocks(
          [block.id],
          [
            {
              type: "whiteboard",
              props: {
                scene: stored.scene,
                width: stored.width,
                height: stored.height,
              },
            },
          ] as never,
        );
      }
      const databaseBlocks = editor.document.filter((block) => {
        if (block.type !== "codeBlock") return false;
        const content = block.content as Array<{ text?: string }> | undefined;
        const text = Array.isArray(content)
          ? content.map((item) => item.text ?? "").join("")
          : "";
        return text.includes("正在加载数据表格");
      });
      for (const block of databaseBlocks) {
        let key = block.id;
        let stored = pendingDatabases.get(key);
        if (!stored) {
          const first = pendingDatabases.entries().next().value as
            | [string, { databaseId: string }]
            | undefined;
          if (first) {
            key = first[0];
            stored = first[1];
          }
        }
        if (!stored) continue;
        pendingDatabases.delete(key);
        editor.replaceBlocks(
          [block.id],
          [
            {
              type: "database",
              props: { databaseId: stored.databaseId },
            },
          ] as never,
        );
      }
      if (attempts > 40) window.clearInterval(timer);
    }, 50);
    return () => window.clearInterval(timer);
  }, [editor]);

  const titleRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileBlockRef = useRef<string | null>(null);
  const editorWrapRef = useRef<HTMLDivElement>(null);
  useInlineCommentMarks(
    editorWrapRef,
    (id) => {
      if (commentsOpen) selectComment(id);
    },
    { cursorPointer: false },
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const mounted = useRef(false);
  /** Only one save request in flight; later changes queue behind it. */
  const savingRef = useRef(false);
  const pendingSave = useRef<{ force: boolean } | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttempt = useRef(0);
  /** Only persist after the user actually touches the document. */
  const userEdited = useRef(false);
  const lastSaved = useRef<string>(data.doc ?? "");
  /** Server-side doc version this editor is based on; sent with each save. */
  const baseRef = useRef<string | null>(data.docUpdatedAt ?? null);
  async function insertImage(file: File) {
    const block = editor.getTextCursorPosition().block;
    try {
      const url = await uploadImage(file);
      if (/^\s*\/\S*\s*$/.test(plainText(block))) {
        editor.updateBlock(block.id, { content: [] as never });
      }
      editor.insertBlocks(
        [{ type: "image", props: { url, previewWidth: 720 } }],
        block.id,
        "after",
      );
      editor.focus();
    } catch (error) {
      console.error("插入图片失败", error);
      setOfflineAssetNotice((error as Error)?.message || "图片上传失败，请重试");
      window.setTimeout(() => setOfflineAssetNotice(null), 3200);
    }
  }

  function insertImageUrl(url: string) {
    const block = editor.getTextCursorPosition().block;
    if (/^\s*\/\S*\s*$/.test(plainText(block))) {
      editor.updateBlock(block.id, { content: [] as never });
    }
    editor.insertBlocks(
      [{ type: "image", props: { url, previewWidth: 720 } }],
      block.id,
      "after",
    );
    editor.focus();
  }

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const element = event.target as HTMLElement | null;
      const target = element?.closest?.(".bn-add-file-button");
      if (target) {
        event.preventDefault();
        event.stopPropagation();
        const block = target.closest("[data-id]") as HTMLElement | null;
        fileBlockRef.current = block?.getAttribute("data-id") ?? null;
        fileInputRef.current?.click();
        return;
      }
      if (element?.closest("input, textarea")) return;
      const fileBlock = element?.closest?.('[data-content-type="file"]');
      if (!fileBlock) return;
      const blockId = fileBlock.closest("[data-id]")?.getAttribute("data-id");
      if (!blockId) return;
      const block = editor.getBlock(blockId);
      const url = (block?.props as { url?: string } | undefined)?.url;
      if (url) {
        event.preventDefault();
        window.open(url, "_blank", "noopener,noreferrer");
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const query = page.workspaceId
      ? `?workspaceId=${encodeURIComponent(page.workspaceId)}`
      : "";
    fetch(`/api/pages${query}`)
      .then((response) => response.json())
      .then((data: { pages?: Page[] }) => {
        if (!cancelled && data.pages) setNavPages(data.pages);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [page.workspaceId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === "f"
      ) {
        event.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!highlightBlockId) return;
    const selector = `.bn-block[data-id="${CSS.escape(highlightBlockId)}"]`;
    let interval: ReturnType<typeof setInterval> | null = null;
    let stop: ReturnType<typeof setTimeout> | null = null;
    const start = setTimeout(() => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) return;
      element.scrollIntoView({ block: "center", behavior: "smooth" });
      const ensure = () =>
        document.querySelector<HTMLElement>(selector)?.classList.add(
          "search-target",
        );
      ensure();
      interval = setInterval(ensure, 160);
      stop = setTimeout(() => {
        if (interval) clearInterval(interval);
        document
          .querySelector<HTMLElement>(selector)
          ?.classList.remove("search-target");
      }, 3200);
    }, 450);
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
      if (stop) clearTimeout(stop);
      document
        .querySelector<HTMLElement>(selector)
        ?.classList.remove("search-target");
    };
  }, [highlightBlockId]);

  useEffect(() => {
    const onComment = () => openComments();
    window.addEventListener("lumen:comment-selection", onComment);
    return () =>
      window.removeEventListener("lumen:comment-selection", onComment);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetch("/api/ai/config")
      .then((response) => response.json())
      .then((data: { config?: { enabled?: boolean; hasKey?: boolean } }) => {
        setAIReady(Boolean(data.config?.enabled && data.config?.hasKey));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onAI = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          kind: AIActionKind;
          label: string;
          text?: string;
        }>
      ).detail;
      if (!detail?.kind) return;
      setAISelectedText(detail.text ?? "");
      setAIBlockId(editor.getTextCursorPosition().block.id);
      setAIAction({ kind: detail.kind, label: detail.label });
    };
    window.addEventListener("lumen:ai-action", onAI);
    return () => window.removeEventListener("lumen:ai-action", onAI);
  }, [editor]);

  async function uploadBlockFile(file: File) {
    const blockId = fileBlockRef.current;
    if (!blockId) return;
    try {
      const url = await uploadImage(file);
      editor.updateBlock(blockId, {
        props: { url, name: file.name },
      });
    } catch (error) {
      console.error("上传文件失败", error);
      setOfflineAssetNotice((error as Error)?.message || "文件上传失败，请重试");
      window.setTimeout(() => setOfflineAssetNotice(null), 3200);
    } finally {
      fileBlockRef.current = null;
    }
  }

  /* ------------------------------ theme ------------------------------ */
  useEffect(() => {
    const sync = () =>
      setDark(document.documentElement.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  /* --------------------------- preferences --------------------------- */
  useEffect(() => {
    const sync = () => setShowStats(loadSettings().showStats);
    sync();
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, []);

  useEffect(() => {
    let enabled = loadSettings().codeHighlight;
    const sync = () => {
      const next = loadSettings().codeHighlight;
      if (next === enabled) return;
      enabled = next;
      repaintCodeHighlight(editor);
    };
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, [editor]);
  useEffect(() => {
    const sync = () => {
      const element = editor.domElement;
      if (element) {
        element.setAttribute("spellcheck", String(loadSettings().spellcheck));
      }
    };
    sync();
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, [editor]);

  // Pasting Markdown should always produce real blocks. BlockNote's own
  // detector is conservative and sometimes leaves literal "- ", "## " and
  // "```" text, so parse the clipboard text ourselves before it runs.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const element = editor.domElement;
      const target = event.target as Node | null;
      if (!element || !target || !element.contains(target)) return;

      const clipboard = event.clipboardData;
      if (!clipboard) return;
      if (clipboard.getData("blocknote/html")) return;

      const text = clipboard.getData("text/plain");
      if (!text || text.length < 12) return;
      const markdownLike =
        /^\s{0,3}(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```|\|)/m.test(text) ||
        /\[[^\]]+\]\([^)]+\)/.test(text);
      if (!markdownLike) return;

      const cursor = editor.getTextCursorPosition();
      if (!cursor || cursor.block.type === "codeBlock") return;

      event.preventDefault();
      event.stopPropagation();

      try {
        const blocks = repairMarkdownBlocks(editor.tryParseMarkdownToBlocks(text));
        if (blocks.length === 0) return;
        const isEmpty =
          Array.isArray(cursor.block.content) &&
          cursor.block.content.length === 0;
        const result = isEmpty
          ? editor.replaceBlocks([cursor.block], blocks)
          : editor.insertBlocks(blocks, cursor.block, "after");
        const inserted = Array.isArray(result) ? result : result.insertedBlocks;
        const last = inserted[inserted.length - 1];
        if (last) editor.setTextCursorPosition(last.id, "end");
      } catch {
        /* let a future paste fall back to the editor's own handling */
      }
    };

    document.addEventListener("paste", onPaste, true);
    return () => document.removeEventListener("paste", onPaste, true);
  }, [editor]);

  function closeMoreMenu() {
    setMoreOpen(false);
    setMoreQuery("");
  }

  function toggleMoreMenu(anchor?: HTMLButtonElement | null) {
    if (moreOpen) {
      closeMoreMenu();
      return;
    }
    const rect = (anchor ?? moreButtonRef.current)?.getBoundingClientRect();
    setMorePosition({
      top: Math.round((rect?.bottom ?? 52) + 6),
      right: Math.max(8, Math.round(window.innerWidth - (rect?.right ?? window.innerWidth - 16))),
    });
    setMoreOpen(true);
  }

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreOpen(false);
        setMoreQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  /* --------------------------- title sizing -------------------------- */
  const resizeTitle = useCallback(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    resizeTitle();
  }, [resizeTitle, title]);

  /* ------------------------------ saving ----------------------------- */
  const saveDoc = useCallback(
    async (options?: { force?: boolean }) => {
      const force = options?.force === true;
      if (savingRef.current) {
        pendingSave.current = {
          force: force || pendingSave.current?.force === true,
        };
        return;
      }
      const markSynced = () => {
        retryAttempt.current = 0;
        if (retryTimer.current !== null) {
          clearTimeout(retryTimer.current);
          retryTimer.current = null;
        }
      };
      if (conflictNotice.current && !force) {
        setStatus("conflict");
        return;
      }
      const saveValue = prepareDocForSave(editor.document);
      const json = JSON.stringify(saveValue);
      if (!force && json === lastSaved.current) {
        setStatus("saved");
        markSynced();
        clearOfflineDraft(page.id);
        return;
      }
      savingRef.current = true;
      try {
        saveOfflineDraft(page.id, json, baseRef.current ?? "");
        setStatus("saving");
        const baseAtSend = force ? null : baseRef.current;
        try {
          const res = await fetch(`/api/pages/${page.id}/doc`, {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              doc: saveValue,
              baseUpdatedAt: baseAtSend,
              force,
            }),
          });
          if (res.status === 409) {
            const body = (await res.json().catch(() => null)) as {
              currentUpdatedAt?: string | null;
            } | null;
            // Our own earlier save landed while this one was in flight; the
            // newer doc is a superset, so retry against the fresh base.
            if (!force && baseRef.current !== baseAtSend && baseRef.current) {
              return saveDoc();
            }
            if (!force && lastSaved.current) {
              try {
                const mergedRes = await fetch(`/api/pages/${page.id}/doc`, {
                  method: "PUT",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    doc: saveValue,
                    baseDoc: JSON.parse(lastSaved.current),
                    baseUpdatedAt: baseAtSend,
                    merge: true,
                  }),
                });
                if (mergedRes.ok) {
                  const mergedBody = (await mergedRes.json()) as {
                    savedAt?: string;
                    conflicts?: number;
                    doc?: unknown;
                  };
                  const blocks = parseDoc(JSON.stringify(mergedBody.doc ?? []));
                  if (blocks) {
                    editor.replaceBlocks(
                      editor.document as unknown as DefaultBlock[],
                      blocks as unknown as DefaultBlock[],
                    );
                  }
                  if (mergedBody.savedAt) baseRef.current = mergedBody.savedAt;
                  conflictNotice.current = null;
                  setConflict(false);
                  dirtyRef.current = false;
                  clearOfflineDraft(page.id);
                  lastSaved.current = JSON.stringify(
                    prepareDocForSave(editor.document),
                  );
                  markSynced();
                  setStatus("saved");
                  if (mergedBody.conflicts) setMergeNotice(mergedBody.conflicts);
                  window.dispatchEvent(new Event("shiguang:page-saved"));
                  return;
                }
              } catch {
                /* fall through to the manual conflict banner */
              }
            }
            conflictNotice.current = body?.currentUpdatedAt ?? "";
            markSynced();
            setConflict(true);
            setStatus("conflict");
            return;
          }
          if (!res.ok) throw new Error("save failed");
          const body = (await res.json().catch(() => null)) as {
            savedAt?: string;
          } | null;
          if (body?.savedAt) baseRef.current = body.savedAt;
          conflictNotice.current = null;
          setConflict(false);
          lastSaved.current = json;
          dirtyRef.current = false;
          clearOfflineDraft(page.id);
          cachePageForOfflineSearch(page, documentPlainText(saveValue));
          markSynced();
          setStatus("saved");
          window.dispatchEvent(new Event("shiguang:page-saved"));
        } catch {
          setStatus("offline");
          if (retryTimer.current === null && mounted.current) {
            const delay = saveRetryDelay(retryAttempt.current);
            retryAttempt.current += 1;
            retryTimer.current = setTimeout(() => {
              retryTimer.current = null;
              if (mounted.current) void saveDoc();
            }, delay);
          }
        }
      } finally {
        savingRef.current = false;
        const queued = pendingSave.current;
        pendingSave.current = null;
        if (queued && mounted.current) {
          void saveDoc(queued.force ? { force: true } : undefined);
        }
      }
    },
    [editor, page.id],
  );

  const loadServerVersion = useCallback(async () => {
    const res = await fetch(`/api/pages/${page.id}/doc`);
    if (!res.ok) return;
    const body = (await res.json().catch(() => null)) as {
      doc?: string | null;
      updatedAt?: string | null;
    } | null;
    const blocks = parseDoc(body?.doc ?? null) ?? [];
    editor.replaceBlocks(
      editor.document as unknown as DefaultBlock[],
      blocks as unknown as DefaultBlock[],
    );
    baseRef.current = body?.updatedAt ?? null;
    lastSaved.current = JSON.stringify(prepareDocForSave(editor.document));
    conflictNotice.current = null;
    setConflict(false);
    setMergeNotice(0);
    dirtyRef.current = false;
    clearOfflineDraft(page.id);
    setStatus("saved");
  }, [editor, page.id]);

  useEffect(() => {
    const onSaveKey = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === "s"
      ) {
        event.preventDefault();
        event.stopPropagation();
        void saveDoc();
      }
    };
    window.addEventListener("keydown", onSaveKey, true);
    return () => window.removeEventListener("keydown", onSaveKey, true);
  }, [saveDoc]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.focusMode = focusMode ? "1" : "0";
    return () => {
      delete root.dataset.focusMode;
    };
  }, [focusMode]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "f"
      ) {
        event.preventDefault();
        setFocusMode((value) => !value);
      } else if (event.key === "Escape" && focusMode) {
        setFocusMode(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode]);

  useEffect(() => {
    const queued = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          dataUrl?: string;
          placeholder?: string;
        }>
      ).detail;
      setOfflineAssetNotice("已离线保存，联网后自动上传");
      window.setTimeout(() => setOfflineAssetNotice(null), 2600);
      if (detail?.placeholder && detail.dataUrl) {
        window.setTimeout(() => {
          editor.forEachBlock((block) => {
            const props = block.props as { url?: string };
            if (props.url === detail.placeholder) {
              editor.updateBlock(block.id, {
                props: { ...props, url: detail.dataUrl } as never,
              });
            }
            return true;
          });
        }, 80);
      }
    };
    const replaced = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          from?: string;
          placeholder?: string;
          to?: string;
        }>
      ).detail;
      if (!detail?.to) return;
      const sources = [detail.from, detail.placeholder].filter(
        (value): value is string => Boolean(value),
      );
      editor.forEachBlock((block) => {
        const props = block.props as { url?: string };
        if (props.url && sources.includes(props.url)) {
          editor.updateBlock(block.id, {
            props: { ...props, url: detail.to } as never,
          });
        }
        return true;
      });
      setOfflineAssetNotice("离线图片已上传");
      window.setTimeout(() => setOfflineAssetNotice(null), 2200);
      void saveDoc();
    };
    const sync = () => void flushOfflineAssets();
    window.addEventListener("shiguang:offline-asset-queued", queued);
    window.addEventListener("shiguang:offline-asset-replaced", replaced);
    window.addEventListener("online", sync);
    sync();
    return () => {
      window.removeEventListener("shiguang:offline-asset-queued", queued);
      window.removeEventListener("shiguang:offline-asset-replaced", replaced);
      window.removeEventListener("online", sync);
    };
  }, [editor, saveDoc]);

  useEffect(() => {
    editor.forEachBlock((block) => {
      const props = block.props as { url?: string };
      if (props.url?.startsWith("offline-asset://")) {
        void resolveOfflinePlaceholder(props.url).then((dataUrl) => {
          if (!dataUrl) return;
          editor.updateBlock(block.id, {
            props: { ...props, url: dataUrl } as never,
          });
        });
      }
      return true;
    });
  }, [editor]);

  useEffect(() => {
    cachePageForOfflineSearch(page, documentPlainText(editor.document));
  }, [editor, page]);

  useEditorChange(() => {
    setStats(documentStats(editor.document));
    if (!mounted.current) return;
    dirtyRef.current = true;
    saveOfflineDraft(
      page.id,
      JSON.stringify(prepareDocForSave(editor.document)),
      baseRef.current ?? "",
    );
    if (conflictNotice.current) {
      setStatus("conflict");
      return;
    }
    setStatus("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void saveDoc(), 800);
  }, editor);

  useEffect(() => {
    const draft = loadOfflineDraft(page.id);
    if (!draft || draft.doc === data.doc) {
      if (draft) clearOfflineDraft(page.id);
      return;
    }
    const serverAt = Date.parse(page.updatedAt) || 0;
    if (draft.updatedAt <= serverAt) return;
    const timer = setTimeout(() => {
      try {
        editor.replaceBlocks(editor.document, parseDoc(draft.doc) ?? []);
      } catch {
        return;
      }
      dirtyRef.current = true;
      lastSaved.current = "";
      setStatus(navigator.onLine ? "saving" : "offline");
      if (navigator.onLine) void saveDoc();
    }, 150);
    return () => clearTimeout(timer);
  }, [editor, page.id, page.updatedAt, data.doc, saveDoc]);

  useEffect(() => {
    const onOnline = () => {
      retryAttempt.current = 0;
      if (retryTimer.current !== null) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      void flushOfflineDrafts();
      if (dirtyRef.current) void saveDoc();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [saveDoc]);

  useEffect(() => {
    let cancelled = false;
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      if (
        dirtyRef.current ||
        savingRef.current ||
        Boolean(conflictNotice.current)
      ) {
        return;
      }
      try {
        const metaRes = await fetch(`/api/pages/${page.id}/doc?meta=1`);
        if (!metaRes.ok) return;
        const meta = (await metaRes.json().catch(() => null)) as {
          updatedAt?: string | null;
        } | null;
        if (
          !shouldPullRemoteSync({
            remoteAt: meta?.updatedAt ?? null,
            baseAt: baseRef.current,
            dirty: dirtyRef.current,
            saving: savingRef.current,
            conflicted: Boolean(conflictNotice.current),
          })
        ) {
          return;
        }
        const docRes = await fetch(`/api/pages/${page.id}/doc`);
        if (!docRes.ok) return;
        const payload = (await docRes.json().catch(() => null)) as {
          doc?: string | null;
          updatedAt?: string | null;
        } | null;
        const blocks = parseDoc(payload?.doc ?? null);
        if (!blocks || cancelled) return;
        // The user may have started typing while these fetches were in flight.
        if (dirtyRef.current || savingRef.current || conflictNotice.current) {
          return;
        }
        editor.replaceBlocks(
          editor.document as unknown as DefaultBlock[],
          blocks as unknown as DefaultBlock[],
        );
        baseRef.current = payload?.updatedAt ?? meta?.updatedAt ?? null;
        lastSaved.current = JSON.stringify(prepareDocForSave(editor.document));
        dirtyRef.current = false;
        clearOfflineDraft(page.id);
        setStatus("saved");
        setRemoteSyncNotice(true);
        window.setTimeout(() => setRemoteSyncNotice(false), 2500);
      } catch {
        /* transient failure: retry on the next tick */
      }
    }, 5_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [editor, page.id]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = () => {
      const selection = window.getSelection();
      const wrap = editorWrapRef.current;
      if (
        !wrap ||
        !selection ||
        selection.rangeCount === 0 ||
        !selection.anchorNode ||
        !wrap.contains(selection.anchorNode)
      ) {
        setLocalCursor(null);
        return;
      }
      const anchorEl =
        selection.anchorNode.nodeType === Node.ELEMENT_NODE
          ? (selection.anchorNode as Element)
          : selection.anchorNode.parentElement;
      const blockEl = anchorEl?.closest("[data-id]");
      const blockId = blockEl?.getAttribute("data-id");
      if (!blockEl || !blockId || !wrap.contains(blockEl)) {
        setLocalCursor(null);
        return;
      }
      try {
        const range = document.createRange();
        range.selectNodeContents(blockEl);
        range.setEnd(selection.anchorNode, selection.anchorOffset);
        const offset = range.toString().length;
        let end: number | undefined;
        if (
          !selection.isCollapsed &&
          selection.focusNode &&
          blockEl.contains(selection.focusNode)
        ) {
          const focusRange = document.createRange();
          focusRange.selectNodeContents(blockEl);
          focusRange.setEnd(selection.focusNode, selection.focusOffset);
          const focusOffset = focusRange.toString().length;
          if (focusOffset > offset) end = focusOffset;
        }
        setLocalCursor(
          end === undefined ? { blockId, offset } : { blockId, offset, end },
        );
      } catch {
        setLocalCursor(null);
      }
    };
    const onSelectionChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(read, 300);
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      if (dirtyRef.current) {
        const saveValue = prepareDocForSave(editor.document);
        const json = JSON.stringify(saveValue);
        saveOfflineDraft(page.id, json, baseRef.current ?? "");
        void fetch(`/api/pages/${page.id}/doc`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ doc: saveValue, baseUpdatedAt: baseRef.current }),
          keepalive: true,
        });
      }
    };
  }, [editor, page.id]);

  /* ------------------------------ page -------------------------------- */
  const patchPage = useCallback(
    async (patch: Record<string, unknown>) => {
      await fetch(`/api/pages/${page.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
    },
    [page.id],
  );

  function onTitleChange(value: string) {
    setTitle(value);
    if (titleTimer.current) clearTimeout(titleTimer.current);
    titleTimer.current = setTimeout(async () => {
      await patchPage({ title: value });
      router.refresh();
    }, 450);
  }

  async function onArchive() {
    setMoreOpen(false);
    await patchPage({ archived: true });
    router.push("/");
    router.refresh();
  }

  async function onToggleFavorite() {
    const next = !pinned;
    setPinned(next);
    setMoreOpen(false);
    await patchPage({ pinned: next });
    router.refresh();
  }

  async function onCopyLink() {
    setMoreOpen(false);
    await navigator.clipboard.writeText(
      `${window.location.origin}/p/${page.id}`,
    );
  }

  async function onExportJson() {
    setMoreOpen(false);
    const databaseIds = new Set<string>();
    const walk = (blocks: Array<Record<string, unknown>>) => {
      for (const block of blocks) {
        const props = (block.props ?? {}) as Record<string, unknown>;
        if (block.type === "database" && typeof props.databaseId === "string") {
          databaseIds.add(props.databaseId);
        }
        if (Array.isArray(block.children)) {
          walk(block.children as Array<Record<string, unknown>>);
        }
      }
    };
    walk(editor.document as never);
    const databases: Array<{ id: string; data: unknown }> = [];
    for (const id of databaseIds) {
      const response = await fetch(`/api/databases/${id}`);
      if (!response.ok) continue;
      const result = (await response.json()) as { database?: unknown };
      if (result.database) databases.push({ id, data: result.database });
    }
    const payload = {
      format: "shiguang-page",
      version: 1,
      title: title.trim() || "未命名",
      icon: page.icon,
      cover: page.cover,
      coverY: page.coverY,
      exportedAt: new Date().toISOString(),
      doc: editor.document,
      databases,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${payload.title}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function onExportHtml() {
    setMoreOpen(false);
    const content = editor.blocksToHTMLLossy(editor.document);
    const pageTitle = title.trim() || "未命名";
    const safeTitle = escapeHtml(pageTitle);
    const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<base href="${window.location.origin}/" />
<title>${safeTitle}</title>
<style>
  body { max-width: 760px; margin: 48px auto; padding: 0 24px; color: #1b1b1f; background: #fff; font: 16px/1.75 "Source Serif 4", "Noto Serif SC", Georgia, serif; }
  h1 { font-size: 2.2em; line-height: 1.2; margin: 0 0 1.2em; }
  h2, h3 { line-height: 1.3; margin-top: 1.6em; }
  img { max-width: 100%; height: auto; border-radius: 6px; }
  a { color: #2f6f5e; }
  blockquote { margin: 1.2em 0; padding-left: 1em; border-left: 3px solid #d8d8d2; color: #555; }
  pre { overflow-x: auto; padding: 14px 16px; border-radius: 6px; background: #f6f6f3; font-size: 13px; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  table { border-collapse: collapse; width: 100%; margin: 1.2em 0; }
  th, td { border: 1px solid #ddd; padding: 6px 10px; text-align: left; }
  .callout { padding: 12px 14px; border-radius: 6px; background: #f6f6f3; }
  @media print { body { margin: 0; max-width: none; } }
</style>
</head>
<body>
<h1>${safeTitle}</h1>
${content}
</body>
</html>`;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${pageTitle}.html`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function onExportMarkdown() {
    setMoreOpen(false);
    const markdown = blocksToMarkdown(editor.document);
    downloadMarkdown(title || "未命名", markdown || `# ${title}`);
  }

  function onInsertPageLink(target: Page) {
    editor.insertInlineContent([
      {
        type: "pageLink",
        props: { pageId: target.id, title: target.title.trim() || "未命名" },
      },
      " ",
    ]);
    userEdited.current = true;
    editor.focus();
    void saveDoc();
  }

  function openComments() {
    try {
      const block = editor.getTextCursorPosition().block;
      setAnchor({ blockId: block.id, text: blockText(block) });
    } catch {
      setAnchor({ blockId: null, text: "" });
    }
    setCommentsOpen(true);
  }

  function onRestored(doc: string) {
    const blocks = parseDoc(doc);
    if (!blocks) return;
    editor.replaceBlocks(
      editor.document as unknown as DefaultBlock[],
      blocks as unknown as DefaultBlock[],
    );
    void saveDoc({ force: true });
  }

  const statusLabel =
    status === "saving"
      ? "保存中…"
      : status === "dirty"
        ? "未保存"
        : status === "offline"
          ? "待同步"
          : status === "conflict"
            ? "有冲突"
            : status === "error"
              ? "保存失败"
              : "已保存";

  async function onDuplicate() {
    const response = await fetch(`/api/pages/${page.id}/duplicate`, {
      method: "POST",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { page?: Page };
    if (data.page?.id) {
      router.push(`/p/${data.page.id}`);
      router.refresh();
    }
  }

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (!event.shiftKey && !event.altKey && key === "d") {
        event.preventDefault();
        setMoreOpen(false);
        void onDuplicate();
      } else if (event.shiftKey && key === "p") {
        event.preventDefault();
        setMoreOpen(false);
        setMoveOpen(true);
      } else if (event.altKey && key === "l") {
        event.preventDefault();
        setMoreOpen(false);
        onCopyLink();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moreOpen]);

  function insertAIResult(text: string, kind: AIActionKind) {
    const blockId = aiBlockId;
    if (!blockId) return;
    const blocks =
      kind === "todos"
        ? text
            .split("\n")
            .map((line) =>
              line.replace(/^\s*[-*]\s*(\[[ xX]\]\s*)?/, "").trim(),
            )
            .filter(Boolean)
            .map((line) => ({
              type: "checkListItem" as const,
              props: { checked: false },
              content: [{ type: "text" as const, text: line, styles: {} }],
            }))
        : text
            .split(/\n{2,}/)
            .map((paragraph) => paragraph.trim())
            .filter(Boolean)
            .map((paragraph) => ({
              type: "paragraph" as const,
              content: [
                { type: "text" as const, text: paragraph, styles: {} },
              ],
            }));
    if (blocks.length === 0) return;
    const current = editor.getBlock(blockId) as
      | { content?: Array<{ type?: string; text?: string }> }
      | undefined;
    const hasContent = (current?.content ?? []).some((node) => {
      if (node.type === "pageLink") return true;
      const value = node.text?.trim() ?? "";
      return Boolean(value) && !/^\/\S*$/.test(value);
    });
    const inserted = hasContent
      ? editor.insertBlocks(blocks, blockId, "after")
      : editor.replaceBlocks([blockId], blocks).insertedBlocks;
    const firstId = inserted[0]?.id;
    if (firstId) {
      setTimeout(() => {
        const all = editor.document;
        const index = all.findIndex((block) => block.id === firstId);
        if (index < 0) return;
        const emptyIds: string[] = [];
        for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
          const block = all[cursor];
          const empty =
            block.type === "paragraph" &&
            !(block.content ?? []).some(
              (node) => "text" in node && node.text?.trim(),
            );
          if (!empty) break;
          emptyIds.push(block.id);
        }
        if (emptyIds.length > 0) {
          editor.removeBlocks(emptyIds);
          void saveDoc();
        }
      }, 40);
    }
    userEdited.current = true;
    setStatus("dirty");
    void saveDoc();
    setAIAction(null);
    editor.focus();
  }
  function printPage() {
    setMoreOpen(false);
    setMoreQuery("");
    const details = Array.from(
      document.querySelectorAll<HTMLDetailsElement>(".page-shell details"),
    );
    const previous = details.map((item) => item.open);
    details.forEach((item) => {
      item.open = true;
    });
    const previousTitle = document.title;
    document.title = title.trim() || "未命名";
    const restore = () => {
      details.forEach((item, index) => {
        item.open = previous[index] ?? false;
      });
      document.title = previousTitle;
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);
    window.print();
    setTimeout(restore, 1500);
  }

  const pageMenu = [
    {
      icon: <Star size={20} />,
      label: pinned ? "取消收藏" : "收藏页面",
      onClick: onToggleFavorite,
    },
    {
      icon: <MagnifyingGlass size={20} />,
      label: "页内查找",
      onClick: () => {
        setMoreOpen(false);
        setFindOpen(true);
      },
    },
    {
      icon: <Fullscreen size={20} />,
      label: focusMode ? "退出专注" : "专注模式",
      meta: "Ctrl+⇧+F",
      onClick: () => {
        setMoreOpen(false);
        setFocusMode((value) => !value);
      },
    },
    {
      icon: <ChatCircle size={20} />,
      label: "评论",
      onClick: () => {
        setMoreOpen(false);
        openComments();
      },
    },
    {
      icon: <ShareNetwork size={20} />,
      label: "分享",
      onClick: () => {
        setMoreOpen(false);
        setShareOpen(true);
      },
    },
    {
      icon: <Lock size={20} />,
      label: page.locked ? "页面锁" : "锁定页面",
      onClick: () => {
        setMoreOpen(false);
        setLockOpen(true);
      },
    },
    {
      icon: <LinkSimple size={20} />,
      label: "复制链接",
      meta: "Ctrl+Alt+L",
      separatorBefore: true,
      onClick: () => {
        setMoreOpen(false);
        onCopyLink();
      },
    },
    {
      icon: <Copy size={20} />,
      label: "创建副本",
      meta: "Ctrl+D",
      onClick: () => {
        setMoreOpen(false);
        void onDuplicate();
      },
    },
    {
      icon: <ArrowUp size={20} />,
      label: "移动到",
      meta: "Ctrl+⇧+P",
      onClick: () => {
        setMoreOpen(false);
        setMoveOpen(true);
      },
    },
    {
      icon: <Bell size={20} />,
      label: "提醒我",
      onClick: () => {
        setMoreOpen(false);
        setReminderOpen(true);
      },
    },
    {
      icon: <ClockCounterClockwise size={20} />,
      label: "版本历史",
      onClick: () => {
        setMoreOpen(false);
        setVersionsOpen(true);
      },
    },
    {
      icon: <FileText size={20} />,
      label: "存为模板",
      onClick: () => {
        setMoreOpen(false);
        setTemplateOpen(true);
      },
    },
    {
      icon: <Code size={20} />,
      label: "导出 JSON",
      meta: ".json",
      separatorBefore: true,
      onClick: () => void onExportJson(),
    },
    {
      icon: <Code size={20} />,
      label: "导出 HTML",
      meta: ".html",
      onClick: onExportHtml,
    },
    {
      icon: <Download size={20} />,
      label: "导出 Markdown",
      meta: ".md",
      onClick: onExportMarkdown,
    },
    {
      icon: <FileText size={20} />,
      label: "打印 / PDF",
      meta: "Ctrl+P",
      onClick: printPage,
    },
    {
      icon: <LinkSimple size={20} />,
      label: "链接到页面",
      separatorBefore: true,
      onClick: () => {
        setMoreOpen(false);
        setLinkPickerOpen(true);
      },
    },
    {
      icon: <Trash size={20} />,
      label: "移到回收站",
      danger: true,
      separatorBefore: true,
      onClick: onArchive,
    },
  ];

  return (
    <div className="relative">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void uploadBlockFile(file);
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void insertImage(file);
        }}
      />
      <BackToTop />
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="focus-exit"
          title="退出专注模式（Esc）"
        >
          <Fullscreen size={14} />
          退出专注
        </button>
      )}
      {offlineAssetNotice && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2 text-[11.5px] text-muted shadow-[0_6px_24px_rgba(15,15,15,0.12)]">
          {offlineAssetNotice}
        </div>
      )}
      {remoteSyncNotice && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2 text-[11.5px] text-muted shadow-[0_6px_24px_rgba(15,15,15,0.12)]">
          已同步远端最新内容
        </div>
      )}
      <header className="page-topbar sticky top-0 z-20 flex h-11 items-center justify-between gap-3 bg-canvas/80 pl-2 pr-2 backdrop-blur-md md:pl-11 md:pr-3">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 text-[12.5px] text-faint">
          <Link
            href={
              ancestors.length > 0
                ? `/p/${ancestors[ancestors.length - 1].id}`
                : "/"
            }
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink md:hidden"
            aria-label="返回上一页"
          >
            <ChevronLeft size={16} />
          </Link>
          {pageTabs.length === 0 && (
            <div className="hidden min-w-0 items-center gap-0.5 md:flex">
              {ancestors.map((ancestor, index) => (
                <span
                  key={ancestor.id}
                  className="flex min-w-0 items-center gap-0.5"
                >
                  <Link
                    href={`/p/${ancestor.id}`}
                    className="max-w-[150px] truncate rounded-[var(--lm-radius-control)] px-1.5 py-1 transition-colors hover:bg-hover hover:text-ink"
                  >
                    {ancestor.title.trim() || "未命名"}
                  </Link>
                  {navPages.some((item) => item.parentId === ancestor.id) ? (
                    <BreadcrumbMenu
                      parent={ancestor}
                      pages={navPages}
                      activeId={ancestors[index + 1]?.id ?? page.id}
                    />
                  ) : (
                    <ChevronRight size={11} className="shrink-0" />
                  )}
                </span>
              ))}
            </div>
          )}
          <span
            className={cn(
              "max-w-[160px] truncate rounded-[var(--lm-radius-control)] px-1.5 py-1 text-muted md:max-w-[220px]",
              pageTabs.length > 0 && "md:hidden",
            )}
          >
            {title.trim() || "未命名"}
          </span>
          {pageTabs.length > 0 && (
            <div className="hidden h-full min-w-0 flex-1 items-center md:flex">
              <PageTabStrip
                tabs={pageTabs}
                pageId={page.id}
                onClose={closePageTab}
                onCloseOthers={closeOtherPageTabs}
                onCloseRight={closeRightPageTabs}
                onCloseAll={closeAllPageTabs}
              />
            </div>
          )}
          {sidebar.hidden && (
            <IconButton
              title="在侧栏定位"
              onClick={locateInSidebar}
              className="ml-0.5 hidden shrink-0 md:flex"
            >
              <Locate size={16} />
            </IconButton>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <PresenceAvatars
            pageId={page.id}
            editing={status === "dirty" || status === "saving"}
            cursor={localCursor}
          />
          <span
            className={cn(
              "mr-1.5 hidden text-[11.5px] tabular-nums sm:inline",
              status === "error" || status === "conflict"
                ? "text-danger"
                : status === "offline"
                  ? "text-accent"
                  : "text-faint",
            )}
          >
            {statusLabel}
            {showStats ? ` · ${formatNumber(stats.words, loadSettings())} ${loadSettings().language === "en" ? "words" : "字"}` : null}
          </span>
          <IconButton
            title={pinned ? "取消收藏" : "收藏"}
            onClick={onToggleFavorite}
          >
            <Star
              size={15}
              className={cn(pinned && "fill-current text-accent")}
            />
          </IconButton>
          {aiReady && (
            <IconButton title="问这篇" onClick={() => setAskOpen(true)}>
              <Sparkles size={17} />
            </IconButton>
          )}
          <IconButton
            title="页内查找"
            onClick={() => setFindOpen(true)}
            className="hidden md:flex"
          >
            <MagnifyingGlass size={17} />
          </IconButton>
          <IconButton
            title="评论"
            onClick={openComments}
            badge={data.openComments}
            className="hidden md:flex"
          >
            <ChatCircle size={17} />
          </IconButton>
          <IconButton
            title="历史版本"
            onClick={() => setVersionsOpen(true)}
            className="hidden md:flex"
          >
            <ClockCounterClockwise size={17} />
          </IconButton>
          <IconButton
            title="分享"
            onClick={() => setShareOpen(true)}
            className="hidden md:flex"
          >
            <ShareNetwork size={17} />
          </IconButton>
          <IconButton
            buttonRef={moreButtonRef}
            title="更多"
            onClick={() => toggleMoreMenu(moreButtonRef.current)}
          >
            <DotsThree size={17} />
          </IconButton>
        </div>
      </header>

      {mergeNotice > 0 && (
        <div className="mx-auto w-full max-w-[780px] px-9 pt-3 md:px-12">
          <div className="flex flex-wrap items-center gap-2 rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2 text-[12.5px] text-muted">
            <Info size={15} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              远端修改已自动合并；{mergeNotice}
              处同一段落冲突保留了你的版本，原服务端内容已存入版本历史。
            </span>
            <button
              type="button"
              onClick={() => setMergeNotice(0)}
              className="lm-btn-secondary"
            >
              知道了
            </button>
          </div>
        </div>
      )}

      {conflict && (
        <div className="mx-auto w-full max-w-[780px] px-9 pt-3 md:px-12">
          <div className="flex flex-wrap items-center gap-2 rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2 text-[12.5px] text-muted">
            <Info size={15} className="shrink-0 text-danger" />
            <span className="min-w-0 flex-1">
              这篇页面已在其他位置被修改。自动保存已暂停。
            </span>
            <button
              type="button"
              onClick={() => void loadServerVersion()}
              className="lm-btn-secondary"
            >
              载入最新版本
            </button>
            <button
              type="button"
              onClick={() => void saveDoc({ force: true })}
              className="lm-btn-accent h-8 rounded-[var(--lm-radius-control)] px-3 text-[12.5px] font-medium"
            >
              保留我的版本
            </button>
          </div>
        </div>
      )}

      {moreOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="fixed inset-0"
              style={{ zIndex: 80 }}
              onMouseDown={closeMoreMenu}
            />
            <div
              className="lm-popover fixed overflow-y-auto"
              style={{
                zIndex: 81,
                top: morePosition.top,
                right: morePosition.right,
                width: 265,
                maxHeight: `calc(100dvh - ${morePosition.top + 12}px)`,
              }}
            >
              <div className="lm-popover-search">
                <MagnifyingGlass size={16} />
                <input
                  autoFocus
                  value={moreQuery}
                  onChange={(event) => setMoreQuery(event.target.value)}
                  placeholder="搜索操作…"
                />
              </div>
              {pageMenu
                .filter(
                  (item) =>
                    !moreQuery.trim() ||
                    item.label
                      .toLowerCase()
                      .includes(moreQuery.trim().toLowerCase()),
                )
                .map((item) => (
                  <div key={item.label}>
                    {item.separatorBefore && (
                      <div className="lm-popover-sep" />
                    )}
                    <button
                      className={`lm-popover-item${item.danger ? " is-danger" : ""}`}
                      onClick={item.onClick}
                    >
                      <span className="lm-popover-icon">{item.icon}</span>
                      <span className="lm-popover-label">{item.label}</span>
                      {item.meta && (
                        <span className="lm-popover-meta">{item.meta}</span>
                      )}
                    </button>
                  </div>
                ))}
              {pageMenu.every(
                (item) =>
                  moreQuery.trim() &&
                  !item.label
                    .toLowerCase()
                    .includes(moreQuery.trim().toLowerCase()),
              ) && <div className="lm-popover-empty">没有匹配的操作</div>}
              <div className="lm-popover-sep" />
              <div className="lm-popover-foot">
                <p className="lm-popover-foot-label">上次编辑日期</p>
                <div className="lm-popover-foot-row">
                  <span className="lm-popover-avatar">拾</span>
                  <span>我</span>
                </div>
                <p className="lm-popover-foot-date">
                  {new Date(page.updatedAt).toLocaleString("zh-CN", {
                    dateStyle: "long",
                    timeStyle: "short",
                  })}
                </p>
              </div>
            </div>
          </>,
          document.body,
        )}

      <div
        className={cn(
          "w-full transition-[padding] duration-200",
          commentsOpen && "md:pr-[340px]",
        )}
      >
        {cover && (
          <div
            className={cn(
              "group/cover relative h-[180px] w-full md:h-[250px]",
              isImageCover(cover) && "cursor-grab active:cursor-grabbing",
            )}
            style={{
              ...coverStyle(cover),
              backgroundPosition: isImageCover(cover)
                ? `50% ${coverY}%`
                : undefined,
            }}
            onPointerDown={(event) => {
              if (!isImageCover(cover)) return;
              if ((event.target as HTMLElement).closest("button")) return;
              const rect = event.currentTarget.getBoundingClientRect();
              coverDrag.current = {
                startY: event.clientY,
                startPos: coverY,
                height: rect.height,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const drag = coverDrag.current;
              if (!drag) return;
              const delta = ((event.clientY - drag.startY) / drag.height) * 100;
              setCoverY(
                Math.min(100, Math.max(0, Math.round(drag.startPos - delta))),
              );
            }}
            onPointerUp={() => {
              if (!coverDrag.current) return;
              coverDrag.current = null;
              void patchPage({ coverY });
              router.refresh();
            }}
          >
            <div className="absolute bottom-2.5 right-3 flex gap-1.5 opacity-0 transition-opacity group-hover/cover:opacity-100">
              <button
                type="button"
                onClick={() => setCoverPickerOpen(true)}
                className="rounded-md bg-black/35 px-2 py-1 text-[11.5px] text-white backdrop-blur-sm transition-colors hover:bg-black/50"
              >
                更换封面
              </button>
              <button
                type="button"
                onClick={() => {
                  setCover(null);
                  void patchPage({ cover: null });
                  router.refresh();
                }}
                className="rounded-md bg-black/35 px-2 py-1 text-[11.5px] text-white backdrop-blur-sm transition-colors hover:bg-black/50"
              >
                移除
              </button>
            </div>
          </div>
        )}

        <div className="page-shell mx-auto w-full px-9 pb-44 pt-2 sm:px-6 md:px-12">
        <div className="group/head">
        {icon && (
          <div
            className={cn(
              "group/icon relative -mb-2 h-[78px] w-[78px]",
              cover && "-mt-10",
            )}
          >
            <button
              onClick={() => setIconPickerOpen(true)}
              className="flex h-[78px] w-[78px] items-center justify-center rounded-lg text-[60px] leading-none transition-colors hover:bg-hover"
              title="设置图标"
            >
              <PageIconGlyph icon={icon} size={68} />
            </button>
            <button
              type="button"
              onClick={() => {
                setIcon(null);
                void patchPage({ icon: null });
                router.refresh();
              }}
              className="absolute -right-2 -top-2 hidden h-6 w-6 items-center justify-center rounded-full bg-black/45 text-[14px] leading-none text-white shadow-sm group-hover/icon:flex"
              title="移除图标"
            >
              ×
            </button>
          </div>
        )}
        <div className={cn("flex h-8 items-center gap-1 text-[12px] text-faint opacity-0 transition-opacity duration-100 group-focus-within/head:opacity-100 group-hover/head:opacity-100", icon && "mt-4")}>
          {!icon && (
            <button
              type="button"
              onClick={() => setIconPickerOpen(true)}
              className="lm-btn-ghost"
            >
              <Smiley size={16} />
              添加图标
            </button>
          )}
          {!cover && (
            <button
              type="button"
              onClick={() => setCoverPickerOpen(true)}
              className="lm-btn-ghost"
            >
              <ImageIcon size={16} />
              添加封面
            </button>
          )}
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            className="lm-btn-ghost"
          >
            <MessageSquare size={16} />
            添加评论
          </button>
        </div>
        <textarea
          ref={titleRef}
          value={title}
          rows={1}
          onChange={(e) => onTitleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              editor.focus();
            }
          }}
          placeholder="未命名"
          className="page-title mt-2 w-full resize-none overflow-hidden bg-transparent text-[26px] font-bold leading-[1.18] tracking-[-0.02em] outline-none placeholder:text-faint/60 md:text-[40px]"
        />
        <PageTags
          tags={tags}
          allTags={allTags}
          pageId={page.id}
          onChange={(next) => {
            setTags(next);
            void patchPage({ tags: next }).then(() => router.refresh());
          }}
        />
        </div>

        <div
          ref={editorWrapRef}
          className="lumen-editor relative mt-3"
          onKeyDownCapture={() => {
            userEdited.current = true;
          }}
          onPointerDownCapture={() => {
            userEdited.current = true;
          }}
        >
          <BlockNoteView
            editor={editor}
            theme={dark ? "dark" : "light"}
            formattingToolbar={false}
            linkToolbar={false}
            slashMenu={false}
            sideMenu={false}
            filePanel={false}
            tableHandles={false}
            emojiPicker={false}
            comments={false}
          >
            <FormattingToolbarController
              formattingToolbar={LumenFormattingToolbar}
            />
            <SuggestionMenuController
              triggerCharacter="/"
              suggestionMenuComponent={LumenSlashMenu}
              getItems={async (query) => {
                const insertReplacingCursor = (spec: {
                  type: string;
                  props?: Record<string, unknown>;
                  children?: unknown[];
                }) => {
                  const current = editor.getTextCursorPosition().block;
                  const result = editor.replaceBlocks(
                    [current.id],
                    [spec as never],
                  );
                  return result.insertedBlocks[0];
                };
                const defaults = (
                  getDefaultReactSlashMenuItems(editor) as Array<
                    ReturnType<typeof getDefaultReactSlashMenuItems>[number]
                  >
                ).map((item) =>
                  item.title === "表格" || item.title === "Table"
                    ? { ...item, group: "插入" }
                    : item,
                );
                const custom = {
                  title: "页面链接",
                  subtext: "链接到另一篇笔记",
                  aliases: ["link", "page", "链接", "页面"],
                  group: "插入",
                  icon: <LinkSimple size={16} />,
                  onItemClick: () => setLinkPickerOpen(true),
                };
                const calloutItem = {
                  title: "标注",
                  subtext: "带图标的提示块",
                  aliases: ["callout", "标注", "提示", "note"],
                  group: "插入",
                  icon: <Lightbulb size={16} />,
                  onItemClick: () => {
                    const created = insertReplacingCursor({ type: "callout" });
                    editor.setTextCursorPosition(created.id, "start");
                    editor.focus();
                  },
                };
                const toggleItem = {
                  title: "折叠",
                  subtext: "可展开收起的内容块",
                  aliases: ["toggle", "折叠", "收起", "collapse"],
                  group: "插入",
                  icon: <ChevronRight size={16} />,
                  onItemClick: () => {
                    const created = insertReplacingCursor({
                      type: "toggle",
                      children: [{ type: "paragraph" }],
                    });
                    editor.setTextCursorPosition(created.id, "start");
                    editor.focus();
                  },
                };
                const columnsItem = {
                  title: "分栏",
                  subtext: "两栏并排布局",
                  aliases: ["columns", "分栏", "两栏", "布局", "layout"],
                  group: "插入",
                  icon: <ColumnsIcon size={16} />,
                  onItemClick: () => {
                    const created = insertReplacingCursor({
                      type: "columns",
                      children: [
                        { type: "column", children: [{ type: "paragraph" }] },
                        { type: "column", children: [{ type: "paragraph" }] },
                      ],
                    });
                    const first = created.children?.[0]?.children?.[0];
                    if (first) editor.setTextCursorPosition(first.id, "start");
                    editor.focus();
                  },
                };
                const mathItems = getMathSlashMenuItems(editor).map((item) => ({
                  ...item,
                  group: "插入",
                  icon: <Formula size={16} />,
                }));
                const imageItem = {
                  title: "图片",
                  subtext: "粘贴、拖入或从本地选择",
                  aliases: ["image", "img", "图片", "照片", "截图"],
                  group: "媒体",
                  icon: <ImageIcon size={16} />,
                  onItemClick: () => setImagePickerOpen(true),
                };
                const whiteboardItem = {
                  title: "画板",
                  subtext: "手绘、图形与箭头",
                  aliases: ["whiteboard", "board", "draw", "画板", "绘图", "白板"],
                  group: "插入",
                  icon: <Palette size={16} />,
                  onItemClick: () => {
                    insertReplacingCursor({
                      type: "whiteboard",
                      props: { scene: "" },
                    });
                    editor.focus();
                  },
                };
                const mermaidItem = {
                  title: "流程图",
                  subtext: "用 Mermaid 语法绘制图表",
                  aliases: [
                    "mermaid",
                    "flowchart",
                    "diagram",
                    "流程图",
                    "图表",
                    "时序图",
                  ],
                  group: "插入",
                  icon: <Sitemap size={16} />,
                  onItemClick: () => {
                    insertReplacingCursor({
                      type: "mermaid",
                      props: { code: DEFAULT_MERMAID_CODE },
                    });
                    editor.focus();
                  },
                };
                const databaseItem = {
                  title: "数据表格",
                  subtext: "属性、记录与视图",
                  aliases: [
                    "database",
                    "table",
                    "数据表格",
                    "数据库",
                    "表格",
                  ],
                  group: "插入",
                  icon: <ColumnsIcon size={16} />,
                  onItemClick: async () => {
                    const response = await fetch("/api/databases", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ pageId: page.id }),
                    });
                    if (!response.ok) return;
                    const payload = (await response.json()) as {
                      database?: { id?: string };
                    };
                    const databaseId = payload.database?.id;
                    if (!databaseId) return;
                    insertReplacingCursor({
                      type: "database",
                      props: { databaseId },
                    });
                    editor.focus();
                  },
                };
                const htmlItem = {
                  title: "HTML",
                  subtext: "插入 HTML 片段或导入页面",
                  aliases: ["html", "embed", "片段", "网页", "导入"],
                  group: "插入",
                  icon: <Code size={16} />,
                  onItemClick: () => {
                    const created = insertReplacingCursor({
                      type: "htmlEmbed",
                      props: { html: "" },
                    });
                    setHtmlEmbedId(created.id);
                    setHtmlDialogOpen(true);
                  },
                };
                const startAI = (kind: AIActionKind, label: string) => {
                  setAISelectedText(editor.getSelectedText());
                  setAIBlockId(editor.getTextCursorPosition().block.id);
                  setAIAction({ kind, label });
                };
                const aiItems = [
                  {
                    title: "续写",
                    subtext: "根据前文继续写",
                    aliases: ["ai", "continue", "续写", "接着写"],
                    group: "AI",
                    icon: <Sparkles size={16} />,
                    onItemClick: () => startAI("continue", "续写"),
                  },
                  {
                    title: "润色",
                    subtext: "保留原意，改写语句",
                    aliases: ["ai", "polish", "润色", "改写"],
                    group: "AI",
                    icon: <TextAa size={16} />,
                    onItemClick: () => startAI("polish", "润色"),
                  },
                  {
                    title: "总结",
                    subtext: "压缩成一段摘要",
                    aliases: ["ai", "summary", "总结", "摘要"],
                    group: "AI",
                    icon: <FileText size={16} />,
                    onItemClick: () => startAI("summary", "总结"),
                  },
                  {
                    title: "翻译",
                    subtext: "中英互译",
                    aliases: ["ai", "translate", "翻译"],
                    group: "AI",
                    icon: <Language size={16} />,
                    onItemClick: () => startAI("translate", "翻译"),
                  },
                  {
                    title: "提取待办",
                    subtext: "从内容里整理行动项",
                    aliases: ["ai", "todos", "待办", "行动项"],
                    group: "AI",
                    icon: <CheckSquare size={16} />,
                    onItemClick: () => startAI("todos", "提取待办"),
                  },
                ];
                const mediaDefaults = defaults.filter(
                  (item) =>
                    item.title !== "图片" &&
                    item.title !== "Image" &&
                    item.group === "媒体",
                );
                const otherDefaults = defaults.filter(
                  (item) =>
                    item.title !== "图片" &&
                    item.title !== "Image" &&
                    item.group !== "媒体",
                );
                const all = [
                  custom,
                  calloutItem,
                  toggleItem,
                  columnsItem,
                  ...mathItems,
                  whiteboardItem,
                  mermaidItem,
                  databaseItem,
                  ...otherDefaults,
                  imageItem,
                  htmlItem,
                  ...mediaDefaults,
                  ...aiItems,
                ];
                const q = query.trim().toLowerCase();
                if (!q) return all;
                return all.filter(
                  (item) =>
                    item.title.toLowerCase().includes(q) ||
                    item.aliases?.some((alias: string) =>
                      alias.toLowerCase().includes(q),
                    ),
                );
              }}
            />
          </BlockNoteView>
          <BlockHandle
            editor={editor}
            containerRef={editorWrapRef}
            onEdit={() => {
              userEdited.current = true;
              setStatus("dirty");
              void saveDoc();
            }}
          />
          <CodeBlockTools
            editor={editor}
            containerRef={editorWrapRef}
            onEdit={() => {
              userEdited.current = true;
              setStatus("dirty");
              repaintCodeHighlight(editor);
              void saveDoc();
            }}
          />
          <ImageTools
            editor={editor}
            containerRef={editorWrapRef}
            onEdit={() => {
              userEdited.current = true;
              setStatus("dirty");
              void saveDoc();
            }}
          />
          <FileTools
            editor={editor}
            containerRef={editorWrapRef}
            pageId={page.id}
          />
          <FileDownloadActions editor={editor} containerRef={editorWrapRef} />
          <TableTools
            editor={editor}
            containerRef={editorWrapRef}
            onEdit={() => {
              userEdited.current = true;
              setStatus("dirty");
              void saveDoc();
            }}
          />
        </div>

        <PageOutline editor={editor} />

        {backlinks.length > 0 && (
          <div className="page-backlinks mt-14 border-t border-line pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-faint">
                反向链接
              </h3>
              <span className="text-[10.5px] tabular-nums text-faint">
                {backlinks.length} 个页面
              </span>
            </div>
            <div className="mt-2.5 space-y-0.5">
              {backlinks.map((backlink) => (
                <Link
                  key={backlink.id}
                  href={`/p/${backlink.id}`}
                  className="flex items-start gap-2 rounded-md px-2 py-2 text-[13px] text-muted transition-colors hover:bg-hover hover:text-ink"
                >
                  <span className="mt-0.5 flex w-[20px] shrink-0 justify-center">
                    <PageIcon icon={backlink.icon} size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate">
                        {backlink.title.trim() || "未命名"}
                      </span>
                      <span className="ml-auto shrink-0 text-[11px] text-faint">
                        {relativeTime(backlink.updatedAt)}
                      </span>
                    </span>
                    {backlink.snippet && (
                      <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-relaxed text-faint">
                        {backlink.snippet.replace(/\[\[([^\]]+)\]\]/g, "$1")}
                      </span>
                    )}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>

      <div
        className={cn(
          "mobile-page-bar fixed inset-x-0 bottom-0 z-30 items-center justify-around border-t border-line bg-canvas/95 px-2 pt-1.5 backdrop-blur-md md:hidden",
          commentsOpen ? "hidden" : "flex",
        )}
        style={{ paddingBottom: "calc(6px + env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={() => {
            const last = editor.document[editor.document.length - 1];
            if (!last) return;
            const [created] = editor.insertBlocks(
              [{ type: "paragraph" }],
              last,
              "after",
            );
            editor.setTextCursorPosition(created.id, "start");
            editor.focus();
          }}
          className="flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-[var(--lm-radius-control)] text-[10px] text-muted active:bg-hover"
        >
          <Plus size={18} />
          写
        </button>
        <button
          type="button"
          onClick={() => void onToggleFavorite()}
          className={cn(
            "flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-[var(--lm-radius-control)] text-[10px] active:bg-hover",
            pinned ? "text-accent" : "text-muted",
          )}
        >
          <Star size={18} fill={pinned ? "currentColor" : "none"} />
          {pinned ? "已收藏" : "收藏"}
        </button>
        <button
          type="button"
          onClick={openComments}
          className="relative flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-[var(--lm-radius-control)] text-[10px] text-muted active:bg-hover"
        >
          <ChatCircle size={18} />
          评论
          {data.openComments > 0 && (
            <span className="absolute right-2 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-accent px-1 text-[8px] lm-on-accent">
              {data.openComments}
            </span>
          )}
        </button>
        <button
          ref={mobileMoreRef}
          type="button"
          onClick={() => toggleMoreMenu(mobileMoreRef.current)}
          className="flex h-11 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-[var(--lm-radius-control)] text-[10px] text-muted active:bg-hover"
        >
          <DotsThree size={19} />
          更多
        </button>
      </div>

      <PagePicker
        open={moveOpen}
        title="移动到"
        onClose={() => setMoveOpen(false)}
        excludeId={page.id}
        onSelect={(target) => {
          setMoveOpen(false);
          void patchPage({ parentId: target.id }).then(() => router.refresh());
        }}
        onRoot={() => {
          setMoveOpen(false);
          void patchPage({ parentId: null }).then(() => router.refresh());
        }}
      />
      <PagePicker
        open={linkPickerOpen}
        onClose={() => setLinkPickerOpen(false)}
        onSelect={onInsertPageLink}
        excludeId={page.id}
      />
      <ImagePicker
        open={imagePickerOpen}
        onClose={() => setImagePickerOpen(false)}
        onSelect={(url) => {
          setImagePickerOpen(false);
          insertImageUrl(url);
        }}
      />
      <HtmlImportDialog
        open={htmlDialogOpen}
        onClose={() => setHtmlDialogOpen(false)}
        onSnippet={(html) => {
          if (htmlEmbedId) {
            editor.updateBlock(htmlEmbedId, { props: { html } });
          }
          setHtmlEmbedId(null);
        }}
        onImport={(html) => {
          if (htmlEmbedId) {
            try {
              const parsed = new DOMParser().parseFromString(html, "text/html");
              const importedTitle = parsed.querySelector("title")?.textContent?.trim();
              parsed
                .querySelectorAll("script, style, link, meta, base")
                .forEach((node) => node.remove());
              const blocks = editor.tryParseHTMLToBlocks(
                parsed.body.innerHTML || html,
              );
              if (blocks.length > 0) {
                editor.replaceBlocks([htmlEmbedId], blocks);
              } else {
                editor.updateBlock(htmlEmbedId, { props: { html } });
              }
              if (importedTitle && (!title.trim() || title.trim() === "未命名")) {
                setTitle(importedTitle);
                void patchPage({ title: importedTitle });
              }
            } catch {
              editor.updateBlock(htmlEmbedId, { props: { html } });
            }
          }
          setHtmlEmbedId(null);
        }}
      />
      <CoverPicker
        open={coverPickerOpen}
        onClose={() => setCoverPickerOpen(false)}
        value={cover}
        onChange={(next) => {
          setCover(next);
          setCoverY(50);
          void patchPage({ cover: next, coverY: 50 });
          router.refresh();
        }}
      />
      <IconPicker
        open={iconPickerOpen}
        onClose={() => setIconPickerOpen(false)}
        onChange={(next) => {
          setIcon(next);
          void patchPage({ icon: next });
          router.refresh();
        }}
      />
      <ShareDialog
        pageId={page.id}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
      <VersionsDialog
        pageId={page.id}
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        onRestored={onRestored}
      />
      <PageLockDialog
        open={lockOpen}
        onClose={() => setLockOpen(false)}
        pageId={page.id}
        locked={page.locked}
        onChanged={() => router.refresh()}
      />
      <SaveTemplateDialog
        open={templateOpen}
        defaultName={title}
        icon={icon}
        doc={JSON.stringify(editor.document)}
        workspaceId={page.workspaceId ?? null}
        onClose={() => setTemplateOpen(false)}
      />
      <CommentsPanel
        pageId={page.id}
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        anchor={anchor}
        focusCommentId={focusCommentId}
      />
      <AskPage
        open={askOpen}
        pageId={page.id}
        pageTitle={title}
        onClose={() => setAskOpen(false)}
      />
      <PageFind
        editor={editor}
        open={findOpen}
        onClose={() => setFindOpen(false)}
      />
      <ReminderDialog
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        pageId={page.id}
        pageTitle={title}
      />
      <AIActionDialog
        open={Boolean(aiAction)}
        action={aiAction}
        pageId={page.id}
        selectedText={aiSelectedText}
        onInsert={insertAIResult}
        onClose={() => setAIAction(null)}
      />
    </div>
  );
}


function IconButton({
  title,
  onClick,
  children,
  badge,
  className,
  buttonRef,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  badge?: number;
  className?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      onClick={onClick}
      title={title}
      aria-label={title}
      className={cn(
        "relative flex h-7 w-7 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink",
        className,
      )}
    >
      {children}
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-medium lm-on-accent">
          {badge}
        </span>
      ) : null}
    </button>
  );
}
