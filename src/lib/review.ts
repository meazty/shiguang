import { getDoc, listPages, saveDoc } from "@/lib/pages";
import { asyncGetDoc, asyncListPages } from "@/lib/pages-async";
import { asyncSaveDoc } from "@/lib/pages-async-save";
import type { Page } from "@/lib/types";
import { todayKey } from "@/lib/utils";

type ReviewTodo = {
  blockId: string;
  text: string;
  pageId: string;
  pageTitle: string;
};

export type ReviewData = {
  dateKey: string;
  dateLabel: string;
  stats: {
    todayCount: number;
    yesterdayCount: number;
    unfinishedCount: number;
    words: number;
  };
  daily: {
    pageId: string | null;
    hasContent: boolean;
  };
  todayEdited: Page[];
  yesterdayEdited: Page[];
  todos: ReviewTodo[];
  randomPage: Page | null;
};

function localDay(iso: string): string {
  const date = new Date(iso);
  return todayKey(date);
}

function inlineText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((node) => {
      if (!node || typeof node !== "object") return "";
      const item = node as { text?: string; content?: unknown };
      return `${item.text ?? ""}${inlineText(item.content)}`;
    })
    .join("");
}

function todoText(content: unknown): string {
  return inlineText(content).trim();
}

function walkTodos(
  blocks: unknown,
  page: Page,
  out: ReviewTodo[],
): void {
  if (!Array.isArray(blocks)) return;
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as {
      id?: string;
      type?: string;
      props?: { checked?: boolean };
      content?: unknown;
      children?: unknown;
    };
    if (
      block.type === "checkListItem" &&
      block.props?.checked !== true &&
      block.id
    ) {
      const text = todoText(block.content);
      if (text) {
        out.push({
          blockId: block.id,
          text,
          pageId: page.id,
          pageTitle: page.title.trim() || "未命名",
        });
      }
    }
    walkTodos(block.children, page, out);
  }
}

function countWords(text: string): number {
  const cjk = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0;
  const words = text.match(/[A-Za-z0-9_]+/g)?.length ?? 0;
  return cjk + words;
}

export function buildReview(now = new Date()): ReviewData {
  const pages = listPages();
  const docs = new Map<string, string>();
  for (const page of pages) {
    const doc = getDoc(page.id);
    if (doc) docs.set(page.id, doc);
  }
  return buildReviewFrom(pages, docs, now);
}

function buildReviewFrom(
  pages: Page[],
  docs: Map<string, string>,
  now: Date,
): ReviewData {
  const today = todayKey(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = todayKey(yesterdayDate);

  const texts = new Map<string, string>();
  for (const [pageId, doc] of docs) {
    try {
      const blocks = JSON.parse(doc) as unknown;
      texts.set(pageId, inlineText(blocks));
    } catch {
      texts.set(pageId, "");
    }
  }

  const dailyPage =
    pages.find((page) => page.title.trim() === today) ?? null;
  const dailyDoc = dailyPage ? docs.get(dailyPage.id) : null;
  const dailyHasContent = Boolean(
    dailyDoc && inlineText(JSON.parse(dailyDoc)).trim(),
  );

  const todayEdited = pages
    .filter((page) => localDay(page.updatedAt) === today)
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  const yesterdayEdited = pages
    .filter((page) => localDay(page.updatedAt) === yesterday)
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

  const todos: ReviewTodo[] = [];
  let unfinishedCount = 0;
  for (const page of pages) {
    const doc = docs.get(page.id);
    if (!doc) continue;
    try {
      const blocks = JSON.parse(doc) as unknown;
      const before = todos.length;
      walkTodos(blocks, page, todos);
      unfinishedCount += todos.length - before;
    } catch {
      /* ignore malformed docs */
    }
  }

  const words = todayEdited.reduce(
    (sum, page) => sum + countWords(texts.get(page.id) ?? ""),
    0,
  );

  const older = pages.filter(
    (page) =>
      page.id !== dailyPage?.id &&
      new Date(page.updatedAt).getTime() <
        now.getTime() - 14 * 24 * 60 * 60 * 1000,
  );
  const pool = older.length > 0 ? older : pages.filter((page) => page.id !== dailyPage?.id);
  const hash = [...today].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const randomPage = pool.length > 0 ? pool[hash % pool.length] : null;

  return {
    dateKey: today,
    dateLabel: now.toLocaleDateString("zh-CN", {
      month: "long",
      day: "numeric",
      weekday: "long",
    }),
    stats: {
      todayCount: todayEdited.length,
      yesterdayCount: yesterdayEdited.length,
      unfinishedCount,
      words,
    },
    daily: { pageId: dailyPage?.id ?? null, hasContent: dailyHasContent },
    todayEdited: todayEdited.slice(0, 8),
    yesterdayEdited: yesterdayEdited.slice(0, 6),
    todos: todos.slice(0, 8),
    randomPage,
  };
}
export function setReviewTodoChecked(
  pageId: string,
  blockId: string,
  checked: boolean,
): boolean {
  const doc = getDoc(pageId);
  if (!doc) return false;
  let blocks: unknown;
  try {
    blocks = JSON.parse(doc);
  } catch {
    return false;
  }
  function mark(items: unknown): boolean {
    if (!Array.isArray(items)) return false;
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const block = raw as {
        id?: string;
        type?: string;
        props?: Record<string, unknown>;
        children?: unknown;
      };
      if (block.id === blockId && block.type === "checkListItem") {
        block.props = { ...(block.props ?? {}), checked };
        return true;
      }
      if (mark(block.children)) return true;
    }
    return false;
  }
  if (!mark(blocks)) return false;
  saveDoc(pageId, JSON.stringify(blocks));
  return true;
}
export function completeReviewTodo(
  pageId: string,
  blockId: string,
): boolean {
  return setReviewTodoChecked(pageId, blockId, true);
}

export async function setReviewTodoCheckedAsync(
  pageId: string,
  blockId: string,
  checked: boolean,
): Promise<boolean> {
  const doc = await asyncGetDoc(pageId);
  if (!doc) return false;
  let blocks: unknown;
  try {
    blocks = JSON.parse(doc);
  } catch {
    return false;
  }
  function mark(items: unknown): boolean {
    if (!Array.isArray(items)) return false;
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const block = raw as {
        id?: string;
        type?: string;
        props?: Record<string, unknown>;
        children?: unknown;
      };
      if (block.id === blockId && block.type === "checkListItem") {
        block.props = { ...(block.props ?? {}), checked };
        return true;
      }
      if (mark(block.children)) return true;
    }
    return false;
  }
  if (!mark(blocks)) return false;
  const result = await asyncSaveDoc(pageId, JSON.stringify(blocks), {
    force: true,
  });
  return result.ok;
}

export function completeReviewTodoAsync(
  pageId: string,
  blockId: string,
): Promise<boolean> {
  return setReviewTodoCheckedAsync(pageId, blockId, true);
}
export async function buildReviewAsync(
  now = new Date(),
  pagesOverride?: Page[],
): Promise<ReviewData> {
  const pages = pagesOverride ?? (await asyncListPages());
  const docs = new Map<string, string>();
  for (const page of pages) {
    const doc = await asyncGetDoc(page.id);
    if (doc) docs.set(page.id, doc);
  }
  return buildReviewFrom(pages, docs, now);
}