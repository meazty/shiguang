type PendingAsset = {
  id: string;
  dataUrl: string;
  name: string;
  type: string;
  createdAt: number;
  placeholder?: string;
};

const DB_NAME = "shiguang-offline-assets";
const STORE = "pending";
const MAX_OFFLINE_ASSET_BYTES = 20_000_000;
export const INLINE_OFFLINE_LIMIT = 1_500_000;
const urlToPlaceholder = new Map<string, string>();
let flushing = false;

function placeholderFor(id: string): string {
  return `offline-asset://${id}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: "id" });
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

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function canQueueOffline(file: File): boolean {
  return file.size <= MAX_OFFLINE_ASSET_BYTES;
}

/**
 * Convert transient data URLs back to stable placeholders before persisting.
 * Large files resolve to a data URL for rendering, but the document keeps the
 * small placeholder so it stays below the doc size limit.
 */
export function prepareDocForSave<T>(doc: T): T {
  try {
    return JSON.parse(
      JSON.stringify(doc, (key, value) => {
        if (
          (key === "url" || key === "src") &&
          typeof value === "string" &&
          urlToPlaceholder.has(value)
        ) {
          return urlToPlaceholder.get(value);
        }
        return value;
      }),
    ) as T;
  } catch {
    return doc;
  }
}

export async function resolveOfflinePlaceholder(
  value: string,
): Promise<string | null> {
  if (!value.startsWith("offline-asset://")) return null;
  const id = value.slice("offline-asset://".length);
  const db = await openDb();
  const tx = db.transaction(STORE, "readonly");
  const item = (await requestResult(
    tx.objectStore(STORE).get(id),
  )) as PendingAsset | undefined;
  db.close();
  if (!item) return null;
  urlToPlaceholder.set(item.dataUrl, placeholderFor(id));
  return item.dataUrl;
}

export async function queueOfflineAsset(
  dataUrl: string,
  name: string,
  type: string,
): Promise<{ id: string; placeholder: string; dataUrl: string }> {
  const id = crypto.randomUUID();
  const placeholder = placeholderFor(id);
  urlToPlaceholder.set(dataUrl, placeholder);
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put({
    id,
    placeholder,
    dataUrl,
    name,
    type,
    createdAt: Date.now(),
  } satisfies PendingAsset);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return { id, placeholder, dataUrl };
}

async function listPending(): Promise<PendingAsset[]> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readonly");
  const items = await requestResult(tx.objectStore(STORE).getAll());
  db.close();
  return items as PendingAsset[];
}

async function removePending(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function dataUrlToFile(item: PendingAsset): Promise<File> {
  const blob = await (await fetch(item.dataUrl)).blob();
  return new File([blob], item.name || "offline-asset", {
    type: item.type || blob.type,
  });
}

export async function flushOfflineAssets(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine || flushing) return 0;
  flushing = true;
  let synced = 0;
  try {
    const pending = await listPending();
    for (const item of pending) {
      try {
        const file = await dataUrlToFile(item);
        const body = new FormData();
        body.append("file", file);
        const upload = await fetch("/api/upload", {
          method: "POST",
          body,
        });
        if (!upload.ok) continue;
        const payload = (await upload.json()) as { url?: string };
        if (!payload.url) continue;
        const sources = [item.dataUrl, item.placeholder].filter(
          (value): value is string => Boolean(value),
        );
        let replaced = false;
        for (const from of sources) {
          const finalize = await fetch("/api/offline-assets/finalize", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ from, to: payload.url }),
          });
          if (finalize.ok) replaced = true;
        }
        if (!replaced) continue;
        await removePending(item.id);
        window.dispatchEvent(
          new CustomEvent("shiguang:offline-asset-replaced", {
            detail: {
              from: item.dataUrl,
              placeholder: item.placeholder,
              to: payload.url,
            },
          }),
        );
        synced += 1;
      } catch {
        /* keep this asset for the next retry */
      }
    }
  } finally {
    flushing = false;
  }
  return synced;
}

export function notifyOfflineAssetQueued(detail: {
  dataUrl: string;
  placeholder: string;
  fileName: string;
}): void {
  window.dispatchEvent(
    new CustomEvent("shiguang:offline-asset-queued", { detail }),
  );
}
