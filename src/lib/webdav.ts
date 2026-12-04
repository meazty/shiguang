import { getAsyncDbAdapter } from "@/lib/db/client";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";

export type WebdavConfig = {
  url: string;
  username: string;
  password: string;
};

const META_KEY = "webdav_backup";
const DEFAULT_CONFIG: WebdavConfig = { url: "", username: "", password: "" };

export type WebdavObject = {
  key: string;
  size: number;
  updatedAt: string;
};

export function normalizeWebdavConfig(input: Partial<WebdavConfig>): WebdavConfig {
  return {
    url: typeof input.url === "string" ? input.url.trim() : "",
    username: typeof input.username === "string" ? input.username : "",
    password: typeof input.password === "string" ? input.password : "",
  };
}

export function webdavReady(config: WebdavConfig): boolean {
  return /^https?:\/\//i.test(config.url);
}

export async function readWebdavConfigAsync(): Promise<WebdavConfig> {
  try {
    const row = await getAsyncDbAdapter().get<{ value?: string }>(
      "SELECT value FROM meta WHERE key = ?",
      [META_KEY],
    );
    if (!row?.value) return { ...DEFAULT_CONFIG };
    const config = normalizeWebdavConfig(
      JSON.parse(row.value) as Partial<WebdavConfig>,
    );
    return { ...config, password: decryptSecret(config.password) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function saveWebdavConfigAsync(
  patch: Partial<WebdavConfig>,
): Promise<WebdavConfig> {
  const current = await readWebdavConfigAsync();
  const merged = normalizeWebdavConfig({
    url: patch.url ?? current.url,
    username: patch.username ?? current.username,
    password:
      typeof patch.password === "string" && patch.password.length > 0
        ? patch.password
        : current.password,
  });
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [
      META_KEY,
      JSON.stringify({ ...merged, password: encryptSecret(merged.password) }),
    ],
  );
  return merged;
}

export async function clearWebdavConfigAsync(): Promise<void> {
  await getAsyncDbAdapter().run("DELETE FROM meta WHERE key = ?", [META_KEY]);
}

function authHeader(config: WebdavConfig): Record<string, string> {
  if (!config.username) return {};
  return {
    authorization: `Basic ${Buffer.from(
      `${config.username}:${config.password}`,
      "utf8",
    ).toString("base64")}`,
  };
}

function davUrl(config: WebdavConfig, key: string): URL {
  const url = new URL(config.url.trim());
  const base = url.pathname.replace(/\/+$/, "");
  const segments = key.split("/").filter(Boolean).map(encodeURIComponent);
  url.pathname = `${base}/${segments.join("/")}`;
  return url;
}

async function davRequest(
  config: WebdavConfig,
  method: string,
  key: string,
  options: { body?: string; headers?: Record<string, string> } = {},
): Promise<Response> {
  return fetch(davUrl(config, key), {
    method,
    headers: {
      ...authHeader(config),
      ...(options.headers ?? {}),
    },
    body: options.body,
    signal: AbortSignal.timeout(20000),
  });
}

async function ensureCollection(config: WebdavConfig, key: string): Promise<void> {
  const response = await davRequest(config, "MKCOL", key, {
    headers: { "content-type": "application/xml" },
  });
  if ([200, 201, 204, 405].includes(response.status)) return;
  throw new Error(`WebDAV 创建目录失败 (${response.status})`);
}

export async function testWebdav(config: WebdavConfig): Promise<void> {
  const response = await davRequest(config, "PROPFIND", "", {
    body: PROPFIND_BODY,
    headers: { depth: "0", "content-type": "application/xml" },
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error("WebDAV 账号或密码不正确");
  }
  if (!response.ok && response.status !== 207) {
    throw new Error(`WebDAV 连接失败 (${response.status})`);
  }
}

export async function listWebdavObjects(
  config: WebdavConfig,
  prefix: string,
  limit = 100,
): Promise<WebdavObject[]> {
  const response = await davRequest(config, "PROPFIND", prefix, {
    body: PROPFIND_BODY,
    headers: { depth: "1", "content-type": "application/xml" },
  });
  if (response.status === 404) return [];
  if (!response.ok && response.status !== 207) {
    throw new Error(`WebDAV 列表失败 (${response.status})`);
  }
  const items = parseWebdavList(await response.text(), config, prefix);
  return items.sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, limit);
}

export async function putWebdavObject(
  config: WebdavConfig,
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const parent = key.split("/").slice(0, -1).join("/");
  if (parent) await ensureCollection(config, parent);
  const response = await fetch(davUrl(config, key), {
    method: "PUT",
    headers: {
      ...authHeader(config),
      "content-type": contentType,
    },
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`WebDAV 上传失败 (${response.status})`);
}

export async function getWebdavObject(
  config: WebdavConfig,
  key: string,
): Promise<{ body: Buffer; contentType: string } | null> {
  const response = await davRequest(config, "GET", key);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`WebDAV 下载失败 (${response.status})`);
  return {
    body: Buffer.from(await response.arrayBuffer()),
    contentType:
      response.headers.get("content-type") ?? "application/octet-stream",
  };
}

export async function deleteWebdavObject(
  config: WebdavConfig,
  key: string,
): Promise<void> {
  const response = await davRequest(config, "DELETE", key);
  if (response.status === 404 || response.ok) return;
  throw new Error(`WebDAV 删除失败 (${response.status})`);
}

const PROPFIND_BODY = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:">
  <d:prop>
    <d:getcontentlength/>
    <d:getlastmodified/>
    <d:resourcetype/>
  </d:prop>
</d:propfind>`;

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function parseWebdavList(
  xml: string,
  config: WebdavConfig,
  prefix: string,
): WebdavObject[] {
  const basePath = new URL(config.url.trim()).pathname.replace(/\/+$/, "");
  const items: WebdavObject[] = [];
  const blocks = xml.matchAll(
    /<(?:[\w-]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?response>/gi,
  );
  for (const block of blocks) {
    const body = block[1];
    if (/<(?:[\w-]+:)?collection\b/i.test(body)) continue;
    const href = body.match(/<(?:[\w-]+:)?href[^>]*>([^<]+)<\//i)?.[1];
    if (!href) continue;
    let key = decodeURIComponent(decodeXml(href.trim()));
    if (/^https?:\/\//i.test(key)) key = new URL(key).pathname;
    if (basePath && key.startsWith(basePath)) key = key.slice(basePath.length);
    key = key.replace(/^\/+/, "");
    if (!key || key.endsWith("/") || !key.startsWith(prefix)) continue;
    items.push({
      key,
      size: Number(
        body.match(
          /<(?:[\w-]+:)?getcontentlength[^>]*>(\d+)<\//i,
        )?.[1] ?? 0,
      ),
      updatedAt:
        body.match(
          /<(?:[\w-]+:)?getlastmodified[^>]*>([^<]+)<\//i,
        )?.[1] ?? "",
    });
  }
  return items;
}
