import type { SearchHit } from "@/lib/pages";
import type { Page } from "@/lib/types";

type CachedPage = {
  page: Page;
  text: string;
  savedAt: number;
};

const KEY = "lumen:offline-search";
const LIMIT = 40;
const TEXT_LIMIT = 30_000;

function read(): CachedPage[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as CachedPage[]) : [];
  } catch {
    return [];
  }
}

function write(items: CachedPage[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items.slice(0, LIMIT)));
  } catch {
    /* storage may be full or blocked */
  }
}

export function cachePageForOfflineSearch(page: Page, text: string): void {
  const items = read().filter((item) => item.page.id !== page.id);
  items.unshift({
    page,
    text: text.slice(0, TEXT_LIMIT),
    savedAt: Date.now(),
  });
  write(items);
}

function snippet(text: string, query: string): string | null {
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index < 0) return null;
  const start = Math.max(0, index - 36);
  const end = Math.min(text.length, index + query.length + 64);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ")}${
    end < text.length ? "…" : ""
  }`;
}

export function searchOfflinePages(query: string): SearchHit[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return read()
    .filter((item) => {
      return (
        item.page.title.toLowerCase().includes(needle) ||
        item.text.toLowerCase().includes(needle)
      );
    })
    .slice(0, 20)
    .map((item) => ({
      ...item.page,
      snippet:
        snippet(item.text, needle) ??
        (item.page.title.toLowerCase().includes(needle)
          ? item.page.title
          : null),
      blockId: null,
    }));
}
