export type GalleryItem = { url: string; name: string };

type GalleryPayload = { items: GalleryItem[]; ready: boolean };

let cache: { payload: GalleryPayload; at: number } | null = null;
let pending: Promise<GalleryPayload> | null = null;

const TTL = 30_000;

export function peekGallery(): GalleryPayload | null {
  if (!cache) return null;
  if (Date.now() - cache.at > TTL) return null;
  return cache.payload;
}

export function loadGallery(force = false): Promise<GalleryPayload> {
  if (!force && cache && Date.now() - cache.at <= TTL) {
    return Promise.resolve(cache.payload);
  }
  if (pending) return pending;

  pending = fetch("/api/gallery", {
    headers: { accept: "application/json" },
  })
    .then(async (response) => {
      if (!response.ok) throw new Error("图库加载失败");
      const data = (await response.json()) as GalleryPayload;
      const payload = {
        items: data.items ?? [],
        ready: Boolean(data.ready),
      };
      cache = { payload, at: Date.now() };
      return payload;
    })
    .catch((error) => {
      const payload = { items: [], ready: false };
      if (cache) return cache.payload;
      throw error;
    })
    .finally(() => {
      pending = null;
    });

  return pending;
}

export function invalidateGalleryClient(): void {
  cache = null;
}
