import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { getAccountSetting, getAccountSettingAsync, setAccountSetting, setAccountSettingAsync } from "@/lib/account-settings";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { getAccountAsync } from "@/lib/accounts";
import { safeOutboundUrl } from "@/lib/outbound-url";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";

export type S3Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  prefix: string;
};

export type GalleryConfig = S3Config & {
  /** 复用文件存储的 endpoint / AK / SK，仅单独指定桶与前缀 */
  useStorageServer: boolean;
};

export type StorageConfig = {
  mode: "local" | "s3";
  s3: S3Config;
  gallery: GalleryConfig;
};

const DEFAULT_CONFIG: StorageConfig = {
  mode: "local",
  s3: {
    endpoint: "",
    region: "us-east-1",
    bucket: "files",
    accessKey: "",
    secretKey: "",
    prefix: "shiguang/",
  },
  gallery: {
    useStorageServer: true,
    endpoint: "",
    region: "us-east-1",
    bucket: "images",
    accessKey: "",
    secretKey: "",
    prefix: "",
  },
};

const META_KEY = "storage";

function decodeStorage(config: StorageConfig): StorageConfig {
  config.s3.accessKey = decryptSecret(config.s3.accessKey);
  config.s3.secretKey = decryptSecret(config.s3.secretKey);
  config.gallery.accessKey = decryptSecret(config.gallery.accessKey);
  config.gallery.secretKey = decryptSecret(config.gallery.secretKey);
  return config;
}

function encodeStorage(config: StorageConfig): StorageConfig {
  const next = structuredClone(config);
  next.s3.accessKey = encryptSecret(next.s3.accessKey);
  next.s3.secretKey = encryptSecret(next.s3.secretKey);
  next.gallery.accessKey = encryptSecret(next.gallery.accessKey);
  next.gallery.secretKey = encryptSecret(next.gallery.secretKey);
  return next;
}

export function readStorageConfig(accountId?: string): StorageConfig {
  if (accountId) {
    const scoped = getAccountSetting(accountId, "storage");
    if (scoped) {
      try {
        const parsed = JSON.parse(scoped) as Partial<StorageConfig>;
        return decodeStorage({
          mode: parsed.mode === "s3" ? "s3" : "local",
          s3: { ...DEFAULT_CONFIG.s3, ...(parsed.s3 ?? {}) },
          gallery: { ...DEFAULT_CONFIG.gallery, ...(parsed.gallery ?? {}) },
        });
      } catch {
        /* fall through */
      }
    }
    return structuredClone(DEFAULT_CONFIG);
  }
  try {
    const row = getDb()
      .prepare("SELECT value FROM meta WHERE key = ?")
      .get(META_KEY) as { value?: string } | undefined;
    if (!row?.value) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(row.value) as Partial<StorageConfig>;
    return decodeStorage({
      mode: parsed.mode === "s3" ? "s3" : "local",
      s3: { ...DEFAULT_CONFIG.s3, ...(parsed.s3 ?? {}) },
      gallery: { ...DEFAULT_CONFIG.gallery, ...(parsed.gallery ?? {}) },
    });
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveStorageConfig(next: StorageConfig, accountId?: string): void {
  const stored = encodeStorage(next);
  if (accountId) {
    setAccountSetting(accountId, "storage", JSON.stringify(stored));
    return;
  }
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(META_KEY, JSON.stringify(stored));
}

export function s3Ready(config: StorageConfig): boolean {
  const s3 = config.s3;
  return Boolean(
    config.mode === "s3" &&
      s3.endpoint &&
      s3.bucket &&
      s3.accessKey &&
      s3.secretKey,
  );
}

function usable(config: S3Config | null): config is S3Config {
  return Boolean(
    config && config.endpoint && config.bucket && config.accessKey && config.secretKey,
  );
}

/** 图库桶：可复用文件存储服务器，也可独立配置。 */
export function resolveGallery(config = readStorageConfig()): S3Config | null {
  const gallery = config.gallery;
  if (!gallery.useStorageServer) {
    return usable(gallery) ? { ...gallery } : null;
  }
  if (!s3Ready(config)) return null;
  return {
    ...config.s3,
    bucket: gallery.bucket,
    prefix: gallery.prefix,
  };
}

export function galleryReady(config = readStorageConfig()): boolean {
  return usable(resolveGallery(config));
}

const sha256 = (value: Buffer | string) =>
  crypto.createHash("sha256").update(value).digest("hex");
const hmac = (key: Buffer | string, value: string) =>
  crypto.createHmac("sha256", key).update(value).digest();

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function canonicalUri(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeRfc3986(decodeURIComponent(segment)))
    .join("/");
}

function signedHeaders(
  config: S3Config,
  method: string,
  url: URL,
  payload: Buffer,
): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256(payload);

  const host = url.host;
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signed = "host;x-amz-content-sha256;x-amz-date";

  const query = [...url.searchParams.entries()]
    .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(value)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");

  const canonicalRequest = [
    method,
    canonicalUri(url.pathname),
    query,
    canonicalHeaders,
    signed,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256(canonicalRequest),
  ].join("\n");

  let key = hmac(`AWS4${config.secretKey}`, dateStamp);
  key = hmac(key, config.region);
  key = hmac(key, "s3");
  key = hmac(key, "aws4_request");
  const signature = crypto
    .createHmac("sha256", key)
    .update(stringToSign)
    .digest("hex");

  return {
    Host: host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
  };
}

async function request(
  config: S3Config,
  method: string,
  key: string,
  options: {
    query?: Record<string, string>;
    body?: Buffer;
    contentType?: string;
    signal?: AbortSignal;
  } = {},
): Promise<Response> {
  const base = config.endpoint.replace(/\/+$/, "");
  const url = new URL(`${base}/${config.bucket}${key ? `/${key}` : ""}`);
  if (options.query) url.search = new URLSearchParams(options.query).toString();
  const payload = options.body ?? Buffer.alloc(0);
  const headers = signedHeaders(config, method, url, payload);
  return fetch(safeOutboundUrl(url.toString()), {
    method,
    headers: {
      ...headers,
      ...(options.contentType ? { "content-type": options.contentType } : {}),
    },
    body: payload.length ? new Uint8Array(payload) : undefined,
    redirect: "manual",
    signal: options.signal,
  });
}

export async function listBuckets(config: S3Config): Promise<string[]> {
  const url = new URL(config.endpoint.replace(/\/+$/, ""));
  const headers = signedHeaders(config, "GET", url, Buffer.alloc(0));
  const response = await fetch(safeOutboundUrl(url.toString()), {
    headers,
    redirect: "manual",
  });
  if (!response.ok) throw new Error(`S3 ${response.status}`);
  const xml = await response.text();
  return [...xml.matchAll(/<Name>([^<]+)<\/Name>/g)].map((match) => match[1]);
}

export type GalleryItem = {
  key: string;
  url: string;
  thumbUrl: string;
  name: string;
};

export async function listGallery(
  limit = 200,
  configOverride?: StorageConfig,
): Promise<GalleryItem[]> {
  const config = resolveGallery(configOverride);
  if (!config) return [];
  const response = await request(config, "GET", "", {
    query: { "list-type": "2", "max-keys": String(limit), prefix: config.prefix },
  });
  if (!response.ok) throw new Error(`S3 ${response.status}`);
  const xml = await response.text();
  const items: GalleryItem[] = [];
  for (const match of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) {
    const key = match[1];
    if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(key)) continue;
    items.push({
      key,
      url: `/api/files/gallery/${key.split("/").map(encodeURIComponent).join("/")}`,
      thumbUrl: `/api/gallery/thumb/${key.split("/").map(encodeURIComponent).join("/")}`,
      name: key.split("/").pop() ?? key,
    });
  }
  return items;
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string,
  signal?: AbortSignal,
  configOverride?: S3Config,
): Promise<{ key: string; url: string }> {
  const config = configOverride ?? (await readStorageConfigAsync()).s3;
  const response = await request(config, "PUT", key, {
    body,
    contentType,
    signal,
  });
  if (!response.ok) {
    throw new Error(`S3 上传失败 (${response.status})`);
  }
  return {
    key,
    url: `/api/files/s3/${key.split("/").map(encodeURIComponent).join("/")}`,
  };
}

async function readObject(
  config: S3Config,
  key: string,
): Promise<{ body: Buffer; contentType: string } | null> {
  const response = await request(config, "GET", key);
  if (!response.ok) return null;
  return {
    body: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") ?? "application/octet-stream",
  };
}

export async function getObject(key: string, configOverride?: StorageConfig) {
  const config = configOverride ?? (await storageConfigForKeyAsync(key));
  if (!s3Ready(config)) return null;
  return readObject(config.s3, key);
}

export async function getGalleryObject(
  key: string,
  configOverride?: StorageConfig,
) {
  const config = resolveGallery(
    configOverride ?? (await storageConfigForKeyAsync(key)),
  );
  return config ? readObject(config, key) : null;
}

export async function makeObjectKey(
  originalName: string,
  configOverride?: StorageConfig,
): Promise<string> {
  const prefix =
    (configOverride ?? (await readStorageConfigAsync())).s3.prefix || "";
  const extension =
    originalName.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toLowerCase() ?? "bin";
  return `${prefix}uploads/${crypto.randomUUID()}.${extension}`;
}
export type StoredObject = {
  key: string;
  size: number;
  updatedAt: string;
  url: string;
};

function parseStoredObjects(xml: string): StoredObject[] {
  const items: StoredObject[] = [];
  for (const block of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const body = block[1];
    const key = body.match(/<Key>([^<]+)<\/Key>/)?.[1];
    if (!key) continue;
    items.push({
      key,
      size: Number(body.match(/<Size>(\d+)<\/Size>/)?.[1] ?? 0),
      updatedAt: body.match(/<LastModified>([^<]+)<\/LastModified>/)?.[1] ?? "",
      url: `/api/files/s3/${key.split("/").map(encodeURIComponent).join("/")}`,
    });
  }
  return items;
}

/** List any key prefix in the configured files bucket. */
export async function listObjects(
  prefix: string,
  limit = 100,
  configOverride?: StorageConfig,
): Promise<StoredObject[]> {
  const config = (configOverride ?? (await readStorageConfigAsync())).s3;
  let response: Response | null = null;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await request(config, "GET", "", {
        query: {
          "list-type": "2",
          "max-keys": String(limit),
          prefix,
        },
      });
      if (response.ok) break;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!response || !response.ok) {
    throw new Error(
      lastError ? (lastError as Error).message : `S3 ${response?.status ?? 0}`,
    );
  }
  return parseStoredObjects(await response.text());
}

export async function deleteObject(
  key: string,
  configOverride?: StorageConfig,
): Promise<void> {
  const config = configOverride ?? (await storageConfigForKeyAsync(key));
  if (!s3Ready(config)) throw new Error("文件存储尚未配置");
  const response = await request(config.s3, "DELETE", key);
  if (!response.ok) throw new Error(`S3 删除失败 (${response.status})`);
}
export async function deleteGalleryObject(
  key: string,
  configOverride?: StorageConfig,
): Promise<void> {
  const config = resolveGallery(configOverride);
  if (!config) throw new Error("图库存储尚未配置");
  const response = await request(config, "DELETE", key);
  if (!response.ok) throw new Error(`图库删除失败 (${response.status})`);
}
export async function readStorageConfigAsync(
  accountId?: string,
): Promise<StorageConfig> {
  if (accountId) {
    const scoped = await getAccountSettingAsync(accountId, "storage");
    if (scoped) {
      try {
        const parsed = JSON.parse(scoped) as Partial<StorageConfig>;
        return decodeStorage({
          mode: parsed.mode === "s3" ? "s3" : "local",
          s3: { ...DEFAULT_CONFIG.s3, ...(parsed.s3 ?? {}) },
          gallery: { ...DEFAULT_CONFIG.gallery, ...(parsed.gallery ?? {}) },
        });
      } catch {
        /* fall through */
      }
    }
    return structuredClone(DEFAULT_CONFIG);
  }
  const row = await getAsyncDbAdapter().get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [META_KEY],
  );
  if (!row?.value) return structuredClone(DEFAULT_CONFIG);
  try {
    const parsed = JSON.parse(row.value) as Partial<StorageConfig>;
    return decodeStorage({
      mode: parsed.mode === "s3" ? "s3" : "local",
      s3: { ...DEFAULT_CONFIG.s3, ...(parsed.s3 ?? {}) },
      gallery: { ...DEFAULT_CONFIG.gallery, ...(parsed.gallery ?? {}) },
    });
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

/** 由对象 key 的 accounts/<id>/ 归属决定存储配置；管理员与无归属 key 走全局配置。 */
export async function storageConfigForKeyAsync(
  key: string,
): Promise<StorageConfig> {
  const accountId = key.match(/^accounts\/([^/]+)\//)?.[1];
  if (!accountId) return readStorageConfigAsync();
  const account = await getAccountAsync(accountId);
  return readStorageConfigAsync(
    account && account.role === "owner" ? undefined : accountId,
  );
}

export async function saveStorageConfigAsync(
  next: StorageConfig,
  accountId?: string,
): Promise<void> {
  const stored = encodeStorage(next);
  if (accountId) {
    await setAccountSettingAsync(accountId, "storage", JSON.stringify(stored));
    return;
  }
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [META_KEY, JSON.stringify(stored)],
  );
}
export async function deleteAccountObjects(
  accountId: string,
  configOverride?: StorageConfig,
): Promise<number> {
  const config = configOverride ?? (await readStorageConfigAsync(accountId));
  if (!s3Ready(config)) return 0;
  let removed = 0;
  for (let round = 0; round < 20; round += 1) {
    const objects = await listObjects(`accounts/${accountId}/`, 1000, config);
    if (objects.length === 0) break;
    for (const object of objects) {
      await deleteObject(object.key, config);
      removed += 1;
    }
    if (objects.length < 1000) break;
  }
  return removed;
}