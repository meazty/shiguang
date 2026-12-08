import { APP_VERSION } from "@/lib/app-meta";
import { safeOutboundUrl } from "@/lib/outbound-url";

const CHECK_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 10 * 60_000;
const NOTES_LIMIT = 400;
const DEFAULT_UPDATE_URL =
  "https://api.github.com/repos/meazty/shiguang/releases/latest";
const VERSION_RE = /^[vV]?(\d+(?:\.\d+)*)(?:-r(\d+))?$/;

export type UpdateCheckResult = {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  url: string | null;
  notes: string | null;
  publishedAt: string | null;
  checkedAt: string;
  source: "remote" | "cache";
  error?: string;
};

type RawRelease = {
  version?: unknown;
  url?: unknown;
  notes?: unknown;
  publishedAt?: unknown;
  tag_name?: unknown;
  name?: unknown;
  body?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  created_at?: unknown;
  assets?: unknown;
};

function versionParts(value: string) {
  const match = value.trim().match(VERSION_RE);
  if (!match) return null;
  return {
    parts: match[1].split(".").map(Number),
    revision: Number(match[2] ?? 0),
  };
}

function normalizeVersion(value: string): string | null {
  const parsed = versionParts(value);
  if (!parsed) return null;
  return `${parsed.parts.join(".")}${parsed.revision > 0 ? `-r${parsed.revision}` : ""}`;
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = versionParts(latest);
  const b = versionParts(current);
  if (!a || !b) return false;
  const length = Math.max(a.parts.length, b.parts.length);
  for (let index = 0; index < length; index++) {
    const diff = (a.parts[index] ?? 0) - (b.parts[index] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return a.revision > b.revision;
}

function httpUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

/** Accepts a simple JSON document or a Gitee/GitHub release payload. */
export function extractReleaseInfo(
  payload: unknown,
): {
  version: string;
  url: string | null;
  notes: string | null;
  publishedAt: string | null;
} | null {
  if (!payload || typeof payload !== "object") return null;
  const raw = payload as RawRelease;
  const versionSource =
    typeof raw.version === "string"
      ? raw.version
      : typeof raw.tag_name === "string"
        ? raw.tag_name
        : "";
  const version = normalizeVersion(versionSource);
  if (!version) return null;

  let assetUrl: string | null = null;
  for (const asset of Array.isArray(raw.assets) ? raw.assets : []) {
    if (!asset || typeof asset !== "object") continue;
    const entry = asset as { name?: unknown; browser_download_url?: unknown };
    if (
      typeof entry.name === "string" &&
      entry.name.toLowerCase().endsWith(".fpk")
    ) {
      assetUrl = httpUrl(entry.browser_download_url);
      if (assetUrl) break;
    }
  }

  // Release payloads expose their own API `url`; only simple JSON documents
  // should use it as the download link.
  const simpleUrl = httpUrl(raw.url);
  const url =
    typeof raw.tag_name === "string"
      ? assetUrl ?? httpUrl(raw.html_url) ?? simpleUrl
      : simpleUrl ?? assetUrl ?? httpUrl(raw.html_url);
  const notesSource =
    typeof raw.notes === "string"
      ? raw.notes
      : typeof raw.body === "string"
        ? raw.body
        : typeof raw.name === "string"
          ? raw.name
          : "";
  const notes = notesSource.trim()
    ? notesSource.trim().slice(0, NOTES_LIMIT)
    : null;
  const publishedSource = [raw.publishedAt, raw.published_at, raw.created_at].find(
    (value) => typeof value === "string" && value.trim(),
  );

  return {
    version,
    url,
    notes,
    publishedAt: typeof publishedSource === "string" ? publishedSource : null,
  };
}

let cached: { expires: number; result: UpdateCheckResult } | null = null;

function unavailable(message: string): UpdateCheckResult {
  return {
    currentVersion: APP_VERSION,
    latestVersion: null,
    hasUpdate: false,
    url: null,
    notes: null,
    publishedAt: null,
    checkedAt: new Date().toISOString(),
    source: "remote",
    error: message,
  };
}

export async function checkForUpdateAsync(
  force = false,
): Promise<UpdateCheckResult> {
  if (!force && cached && cached.expires > Date.now()) {
    return { ...cached.result, source: "cache" };
  }
  const source =
    process.env.SHIGUANG_UPDATE_URL?.trim() || DEFAULT_UPDATE_URL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(safeOutboundUrl(source), {
      headers: {
        accept: "application/json",
        "user-agent": `shiguang/${APP_VERSION}`,
      },
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return unavailable(`更新服务返回 HTTP ${response.status}`);
    }
    const info = extractReleaseInfo(await response.json().catch(() => null));
    if (!info) return unavailable("更新信息格式不正确");
    const result: UpdateCheckResult = {
      currentVersion: APP_VERSION,
      latestVersion: info.version,
      hasUpdate: isNewerVersion(info.version, APP_VERSION),
      url: info.url,
      notes: info.notes,
      publishedAt: info.publishedAt,
      checkedAt: new Date().toISOString(),
      source: "remote",
    };
    cached = { expires: Date.now() + CACHE_TTL_MS, result };
    return result;
  } catch (error) {
    return unavailable(
      (error as Error)?.name === "AbortError"
        ? "检查更新超时"
        : "暂时无法检查更新",
    );
  } finally {
    clearTimeout(timer);
  }
}
