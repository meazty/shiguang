type PendingAsset = {
  id: string;
  dataUrl: string;
  name: string;
  type: string;
  createdAt: number;
};

const DB_NAME = "shiguang-offline-assets";
const STORE = "pending";
const MAX_OFFLINE_ASSET_BYTES = 1_500_000;
let flushing = false;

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

export async function queueOfflineAsset(
  dataUrl: string,
  name: string,
  type: string,
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put({
    id: crypto.randomUUID(),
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
        const finalize = await fetch("/api/offline-assets/finalize", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ from: item.dataUrl, to: payload.url }),
        });
        if (!finalize.ok) continue;
        await removePending(item.id);
        window.dispatchEvent(
          new CustomEvent("shiguang:offline-asset-replaced", {
            detail: { from: item.dataUrl, to: payload.url },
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

export function notifyOfflineAssetQueued(): void {
  window.dispatchEvent(new Event("shiguang:offline-asset-queued"));
}
