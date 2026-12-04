type OfflineDraft = {
  doc: string;
  updatedAt: number;
  serverUpdatedAt: string;
};

const KEY = "lumen:offline-drafts";

function readAll(): Record<string, OfflineDraft> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(drafts: Record<string, OfflineDraft>): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(drafts));
  } catch {
    /* storage may be full or blocked */
  }
}

export function loadOfflineDraft(pageId: string): OfflineDraft | null {
  return readAll()[pageId] ?? null;
}

export function saveOfflineDraft(
  pageId: string,
  doc: string,
  serverUpdatedAt: string,
): void {
  const drafts = readAll();
  drafts[pageId] = { doc, updatedAt: Date.now(), serverUpdatedAt };
  writeAll(drafts);
}

export function clearOfflineDraft(pageId: string): void {
  const drafts = readAll();
  if (!(pageId in drafts)) return;
  delete drafts[pageId];
  writeAll(drafts);
}

export function offlineDraftCount(): number {
  return Object.keys(readAll()).length;
}

export async function flushOfflineDrafts(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  const drafts = readAll();
  let synced = 0;
  for (const [pageId, draft] of Object.entries(drafts)) {
    try {
      const response = await fetch(`/api/pages/${pageId}/doc`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          doc: JSON.parse(draft.doc),
          baseUpdatedAt: draft.serverUpdatedAt || null,
        }),
      });
      if (response.ok) {
        clearOfflineDraft(pageId);
        synced += 1;
      } else if (response.status === 404 || response.status === 410) {
        // The page is gone; retrying can never succeed.
        clearOfflineDraft(pageId);
      }
      // 409: the page changed elsewhere — keep the draft until the user resolves it.
    } catch {
      /* keep the draft for the next retry */
    }
  }
  return synced;
}
