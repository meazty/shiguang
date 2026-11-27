import type { SearchHit } from "@/lib/pages";
import type { Page } from "@/lib/types";

type IndexEntry = {
  page: Page;
  text: string;
  savedAt: number;
};

type IndexMeta = {
  updatedAt: number;
  count: number;
};

const DB_NAME = "shiguang-offline-search";
const STORE = "pages";
const META = "meta";
const TEXT_LIMIT = 30_000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "page.id" });
      }
      if (!db.objectStoreNames.contains(META)) {
        db.createObjectStore(META);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function cachePageForOfflineSearch(
  page: Page,
  text: string,
): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({
      page,
      text: text.slice(0, TEXT_LIMIT),
      savedAt: Date.now(),
    } satisfies IndexEntry);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* offline indexing is best-effort */
  }
}

export async function syncOfflineIndex(): Promise<IndexMeta | null> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return null;
  try {
    const response = await fetch("/api/offline-index");
    if (!response.ok) return null;
    const data = (await response.json()) as {
      generatedAt?: string;
      pages?: Array<{
        id: string;
        title: string;
        icon: string | null;
        parentId: string | null;
        workspaceId: string | null;
        tags: string[];
        updatedAt: string;
        text: string;
      }>;
    };
    const pages = data.pages ?? [];
    const db = await openDb();
    const tx = db.transaction([STORE, META], "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    const now = Date.now();
    for (const page of pages) {
      store.put({
        page: {
          id: page.id,
          title: page.title,
          icon: page.icon,
          parentId: page.parentId,
          workspaceId: page.workspaceId,
          tags: page.tags ?? [],
          cover: null,
          coverY: 50,
          position: "0",
          pinned: false,
          locked: false,
          lockHint: null,
          createdAt: page.updatedAt,
          updatedAt: page.updatedAt,
          archivedAt: null,
        },
        text: (page.text ?? "").slice(0, TEXT_LIMIT),
        savedAt: now,
      } satisfies IndexEntry);
    }
    const meta: IndexMeta = { updatedAt: now, count: pages.length };
    tx.objectStore(META).put(meta, "index");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return meta;
  } catch {
    return null;
  }
}

export async function readOfflineIndexMeta(): Promise<IndexMeta | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(META, "readonly");
    const meta = (await requestResult(
      tx.objectStore(META).get("index"),
    )) as IndexMeta | undefined;
    db.close();
    return meta ?? null;
  } catch {
    return null;
  }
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

export async function searchOfflinePages(query: string): Promise<SearchHit[]> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readonly");
    const entries = (await requestResult(
      tx.objectStore(STORE).getAll(),
    )) as IndexEntry[];
    db.close();
    return entries
      .filter(
        (entry) =>
          entry.page.title.toLowerCase().includes(needle) ||
          entry.text.toLowerCase().includes(needle),
      )
      .slice(0, 20)
      .map((entry) => ({
        ...entry.page,
        snippet:
          snippet(entry.text, needle) ??
          (entry.page.title.toLowerCase().includes(needle)
            ? entry.page.title
            : null),
        blockId: null,
      }));
  } catch {
    return [];
  }
}
