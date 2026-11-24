import crypto from "node:crypto";
import { getDb } from "@/lib/db";

export type S3Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  prefix: string;
};

export type StorageConfig = {
  mode: "local" | "s3";
  s3: S3Config;
};

const DEFAULT_CONFIG: StorageConfig = {
  mode: "local",
  s3: {
    endpoint: "",
    region: "us-east-1",
    bucket: "images",
    accessKey: "",
    secretKey: "",
    prefix: "shiguang/",
  },
};

const META_KEY = "storage";

export function readStorageConfig(): StorageConfig {
  try {
    const row = getDb()
      .prepare("SELECT value FROM meta WHERE key = ?")
      .get(META_KEY) as { value?: string } | undefined;
    if (!row?.value) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(row.value) as Partial<StorageConfig>;
    return {
      mode: parsed.mode === "s3" ? "s3" : "local",
      s3: { ...DEFAULT_CONFIG.s3, ...(parsed.s3 ?? {}) },
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveStorageConfig(next: StorageConfig): void {
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(META_KEY, JSON.stringify(next));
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
  method: string,
  url: URL,
  payload: Buffer,
): { headers: Record<string, string>; payloadHash: string } {
  const config = readStorageConfig().s3;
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
    payloadHash,
    headers: {
      Host: host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
    },
  };
}

async function request(
  method: string,
  key: string,
  options: { query?: Record<string, string>; body?: Buffer; contentType?: string } = {},
): Promise<Response> {
  const config = readStorageConfig().s3;
  const base = config.endpoint.replace(/\/+$/, "");
  const url = new URL(`${base}/${config.bucket}${key ? `/${key}` : ""}`);
  if (options.query) url.search = new URLSearchParams(options.query).toString();
  const payload = options.body ?? Buffer.alloc(0);
  const { headers } = signedHeaders(method, url, payload);
  return fetch(url, {
    method,
    headers: {
      ...headers,
      ...(options.contentType ? { "content-type": options.contentType } : {}),
    },
    body: payload.length ? new Uint8Array(payload) : undefined,
  });
}

export async function listBuckets(): Promise<string[]> {
  const config = readStorageConfig().s3;
  const url = new URL(config.endpoint.replace(/\/+$/, ""));
  const { headers } = signedHeaders("GET", url, Buffer.alloc(0));
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`S3 ${response.status}`);
  const xml = await response.text();
  return [...xml.matchAll(/<Name>([^<]+)<\/Name>/g)].map((match) => match[1]);
}

export type GalleryItem = { key: string; url: string; name: string };

export async function listGallery(limit = 120): Promise<GalleryItem[]> {
  const config = readStorageConfig().s3;
  const response = await request("GET", "", {
    query: { "list-type": "2", "max-keys": String(limit) },
  });
  if (!response.ok) throw new Error(`S3 ${response.status}`);
  const xml = await response.text();
  const items: GalleryItem[] = [];
  for (const match of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) {
    const key = match[1];
    if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(key)) continue;
    items.push({
      key,
      url: `/api/files/s3/${key.split("/").map(encodeURIComponent).join("/")}`,
      name: key.split("/").pop() ?? key,
    });
  }
  return items;
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<{ key: string; url: string }> {
  const response = await request("PUT", key, { body, contentType });
  if (!response.ok) {
    throw new Error(`S3 上传失败 (${response.status})`);
  }
  return {
    key,
    url: `/api/files/s3/${key.split("/").map(encodeURIComponent).join("/")}`,
  };
}

export async function getObject(
  key: string,
): Promise<{ body: Buffer; contentType: string } | null> {
  const response = await request("GET", key);
  if (!response.ok) return null;
  const body = Buffer.from(await response.arrayBuffer());
  return {
    body,
    contentType: response.headers.get("content-type") ?? "application/octet-stream",
  };
}

export function makeObjectKey(originalName: string): string {
  const prefix = readStorageConfig().s3.prefix || "";
  const extension = originalName.includes(".")
    ? originalName.split(".").pop()!.toLowerCase()
    : "bin";
  return `${prefix}uploads/${crypto.randomUUID()}.${extension}`;
}
