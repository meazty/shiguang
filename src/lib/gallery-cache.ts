import type { GalleryItem } from "@/lib/s3";

type GalleryCacheEntry = {
  key: string;
  at: number;
  items: GalleryItem[];
};

let cache: GalleryCacheEntry | null = null;

export const GALLERY_CACHE_TTL = 60_000;

export function galleryConfigKey(config: {
  mode: string;
  gallery: {
    useStorageServer: boolean;
    endpoint: string;
    bucket: string;
    prefix: string;
  };
}): string {
  return [
    config.mode,
    config.gallery.useStorageServer ? "shared" : "gallery",
    config.gallery.endpoint,
    config.gallery.bucket,
    config.gallery.prefix,
  ].join("|");
}

export function readGalleryCache(key: string): GalleryItem[] | null {
  if (!cache || cache.key !== key) return null;
  if (Date.now() - cache.at > GALLERY_CACHE_TTL) return null;
  return cache.items;
}

export function writeGalleryCache(
  key: string,
  items: GalleryItem[],
): void {
  cache = { key, at: Date.now(), items };
}

export function invalidateGalleryCache(): void {
  cache = null;
}
