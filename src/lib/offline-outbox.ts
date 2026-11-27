type PendingInbox = {
  id: string;
  content: string;
  createdAt: number;
};

type PendingPage = {
  id: string;
  title: string;
  icon: string | null;
  doc: unknown[];
  parentId: string | null;
  workspaceId: string | null;
  createdAt: number;
};

type Outbox = {
  inbox: PendingInbox[];
  pages: PendingPage[];
};

const KEY = "lumen:offline-outbox";
let flushing = false;

export function requestOutboxSync(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }
  void navigator.serviceWorker.ready
    .then((registration) => {
      const sync = (
        registration as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        }
      ).sync;
      return sync?.register("shiguang-outbox");
    })
    .catch(() => {
      /* background sync is optional */
    });
}

function read(): Outbox {
  if (typeof window === "undefined") return { inbox: [], pages: [] };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return {
      inbox: Array.isArray(parsed.inbox) ? parsed.inbox : [],
      pages: Array.isArray(parsed.pages) ? parsed.pages : [],
    };
  } catch {
    return { inbox: [], pages: [] };
  }
}

function write(outbox: Outbox): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(outbox));
  } catch {
    /* storage may be full or blocked */
  }
}

export function queueOfflineInbox(content: string): void {
  const outbox = read();
  outbox.inbox.push({
    id: crypto.randomUUID(),
    content,
    createdAt: Date.now(),
  });
  write(outbox);
  requestOutboxSync();
  window.dispatchEvent(new Event("shiguang:outbox-queued"));
}

export function listOfflineInbox(): PendingInbox[] {
  return read().inbox;
}

export function removeOfflineInbox(id: string): void {
  const outbox = read();
  outbox.inbox = outbox.inbox.filter((item) => item.id !== id);
  write(outbox);
}

export function queueOfflinePage(input: {
  title: string;
  icon: string | null;
  doc: unknown[];
  parentId: string | null;
  workspaceId: string | null;
}): void {
  const outbox = read();
  outbox.pages.push({
    id: crypto.randomUUID(),
    ...input,
    createdAt: Date.now(),
  });
  write(outbox);
  requestOutboxSync();
  window.dispatchEvent(new Event("shiguang:outbox-queued"));
}

export function offlineOutboxCount(): number {
  const outbox = read();
  return outbox.inbox.length + outbox.pages.length;
}

export async function flushOfflineOutbox(): Promise<{
  inbox: number;
  pages: number;
}> {
  if (typeof window === "undefined" || !navigator.onLine || flushing) {
    return { inbox: 0, pages: 0 };
  }
  flushing = true;
  let inboxCount = 0;
  let pageCount = 0;
  try {
    const outbox = read();
    for (const item of [...outbox.inbox]) {
      try {
        const response = await fetch("/api/inbox", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ content: item.content }),
        });
        if (!response.ok) continue;
        removeOfflineInbox(item.id);
        inboxCount += 1;
      } catch {
        /* keep for retry */
      }
    }
    for (const item of [...read().pages]) {
      try {
        let response = await fetch("/api/pages", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: item.title,
            icon: item.icon,
            parentId: item.parentId,
            workspaceId: item.workspaceId,
            doc: item.doc,
          }),
        });
        if (!response.ok && item.parentId) {
          response = await fetch("/api/pages", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              title: item.title,
              icon: item.icon,
              parentId: null,
              workspaceId: item.workspaceId,
              doc: item.doc,
            }),
          });
        }
        if (!response.ok) continue;
        const current = read();
        current.pages = current.pages.filter((page) => page.id !== item.id);
        write(current);
        pageCount += 1;
      } catch {
        /* keep for retry */
      }
    }
    if (inboxCount + pageCount > 0) {
      window.dispatchEvent(
        new CustomEvent("shiguang:outbox-synced", {
          detail: { inbox: inboxCount, pages: pageCount },
        }),
      );
    }
    return { inbox: inboxCount, pages: pageCount };
  } finally {
    flushing = false;
  }
}
