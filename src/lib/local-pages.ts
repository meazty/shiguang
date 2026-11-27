import { requestOutboxSync } from "@/lib/offline-outbox";

export type LocalPage = {
  id: string;
  title: string;
  icon: string | null;
  doc: string;
  tags: string[];
  parentId: string | null;
  workspaceId: string | null;
  createdAt: string;
  updatedAt: string;
};

const KEY = "lumen:local-pages";

function read(): LocalPage[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as LocalPage[]) : [];
  } catch {
    return [];
  }
}

function write(pages: LocalPage[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(pages));
    window.dispatchEvent(new Event("shiguang:local-pages"));
  } catch {
    /* storage may be full or blocked */
  }
}

export function listLocalPages(): LocalPage[] {
  return read().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function getLocalPage(id: string): LocalPage | null {
  return read().find((page) => page.id === id) ?? null;
}

export function createLocalPage(input: {
  title: string;
  icon: string | null;
  doc: unknown[];
  tags?: string[];
  parentId: string | null;
  workspaceId: string | null;
}): LocalPage {
  const now = new Date().toISOString();
  const page: LocalPage = {
    id: `local-${crypto.randomUUID()}`,
    title: input.title,
    icon: input.icon,
    doc: JSON.stringify(input.doc),
    tags: input.tags ?? [],
    parentId: input.parentId,
    workspaceId: input.workspaceId,
    createdAt: now,
    updatedAt: now,
  };
  write([page, ...read()]);
  requestOutboxSync();
  return page;
}

export function updateLocalPage(
  id: string,
  patch: Partial<Pick<LocalPage, "title" | "icon" | "doc" | "tags">>,
): LocalPage | null {
  const pages = read();
  const index = pages.findIndex((page) => page.id === id);
  if (index < 0) return null;
  const next = {
    ...pages[index],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  pages[index] = next;
  write(pages);
  return next;
}

export function removeLocalPage(id: string): void {
  write(read().filter((page) => page.id !== id));
}

export function openLocalPage(id: string): void {
  try {
    window.localStorage.setItem("shiguang:local-editor", id);
  } catch {
    /* optional persistence */
  }
  window.dispatchEvent(
    new CustomEvent("shiguang:open-local-page", { detail: { id } }),
  );
}

export function closeLocalPage(): void {
  try {
    window.localStorage.removeItem("shiguang:local-editor");
  } catch {
    /* optional persistence */
  }
}

export function restoreLocalPage(): string | null {
  try {
    const id = window.localStorage.getItem("shiguang:local-editor");
    return id && getLocalPage(id) ? id : null;
  } catch {
    return null;
  }
}

export async function flushLocalPage(id: string): Promise<{ id: string; title: string } | null> {
  const page = getLocalPage(id);
  if (!page) return null;
  const body = (doc: unknown[]) => ({
    title: page.title.trim() || "未命名",
    icon: page.icon,
    parentId: page.parentId,
    workspaceId: page.workspaceId,
    doc,
  });
  let parsed: unknown[] = [];
  try {
    const value = JSON.parse(page.doc);
    if (Array.isArray(value)) parsed = value;
  } catch {
    parsed = [];
  }
  const create = (payload: ReturnType<typeof body>) =>
    fetch("/api/pages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  let response = await create(body(parsed));
  if (!response.ok && page.parentId) {
    response = await create({ ...body(parsed), parentId: null });
  }
  if (!response.ok) return null;
  const data = (await response.json()) as { page?: { id: string; title: string } };
  if (!data.page) return null;
  if (page.tags.length > 0) {
    await fetch(`/api/pages/${data.page.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tags: page.tags }),
    });
  }
  removeLocalPage(id);
  return data.page;
}

export async function flushLocalPages(): Promise<number> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return 0;
  let count = 0;
  for (const page of listLocalPages()) {
    const created = await flushLocalPage(page.id);
    if (created) count += 1;
  }
  if (count > 0) {
    window.dispatchEvent(new Event("shiguang:local-pages-flushed"));
  }
  return count;
}
