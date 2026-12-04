import type { Metadata } from "next";
import { headers } from "next/headers";

function localHost(host: string): boolean {
  const name = host.split(":")[0].toLowerCase();
  return (
    name === "localhost" ||
    name === "[::1]" ||
    name === "::1" ||
    name.startsWith("127.") ||
    name.startsWith("10.") ||
    name.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(name)
  );
}

async function siteBase(): Promise<string | undefined> {
  const head = await headers();
  const host = head.get("x-forwarded-host") ?? head.get("host");
  if (!host) return undefined;
  const proto =
    head.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (localHost(host) ? "http" : "https");
  return `${proto}://${host}`;
}

/** Metadata for read-only share links: indexable content stays out of search. */
export async function shareMetadata(title: string): Promise<Metadata> {
  const description = "来自拾光的只读分享页面";
  const base = await siteBase();
  const image = base ? `${base}/icons/icon-512.png` : undefined;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      siteName: "拾光",
      type: "article",
      locale: "zh_CN",
      ...(image
        ? { images: [{ url: image, width: 512, height: 512, alt: "拾光" }] }
        : {}),
    },
    twitter: {
      card: "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}
