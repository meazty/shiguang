import { getAsyncDbAdapter } from "@/lib/db/client";
import { accountForRequestAsync, type Account } from "@/lib/accounts";
import { roleForPageAsync } from "@/lib/permissions";

/**
 * 文件下载权限按存储名（本地文件名为 UUID.ext，S3 为对象 key）记录。
 * 没有记录 = 允许下载；只有显式禁止时才写行。
 */
export type FilePermission = {
  name: string;
  accountId: string | null;
  allowDownload: boolean;
  pageId: string | null;
};

const LOCAL_NAME = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9]{1,10})?$/i;
const S3_PREFIX = "/api/files/s3/";

/** 从文件能力 URL 中解析存储名；非本应用文件 URL 返回 null。 */
export function fileKeyFromUrl(value: string): string | null {
  try {
    const url = new URL(value, "http://placeholder");
    const path = url.pathname;
    if (path.startsWith(S3_PREFIX)) {
      const key = path
        .slice(S3_PREFIX.length)
        .split("/")
        .map((segment) => decodeURIComponent(segment))
        .join("/");
      return key && !key.includes("..") ? key : null;
    }
    if (path.startsWith("/api/files/")) {
      const name = path.slice("/api/files/".length);
      return LOCAL_NAME.test(name) && !name.includes("..") ? name : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** 上传者账号：S3 key 形如 accounts/<id>/...，本地 URL 带 ?account=<id>。 */
export function uploaderForFileUrl(value: string): string | null {
  try {
    const url = new URL(value, "http://placeholder");
    const key = fileKeyFromUrl(value);
    if (!key) return null;
    if (url.pathname.startsWith(S3_PREFIX)) {
      const match = key.match(/^accounts\/([a-z0-9-]+)\//i);
      return match ? match[1] : null;
    }
    const account = url.searchParams.get("account");
    return account && /^[a-z0-9-]+$/i.test(account) ? account : null;
  } catch {
    return null;
  }
}

function allowValue(value: unknown): boolean {
  return (
    value === true || value === 1 || value === "1" || value === "t"
  );
}

export async function getFilePermissionAsync(
  name: string,
): Promise<FilePermission | null> {
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT name, account_id, allow_download, page_id FROM file_permissions WHERE name = ?",
    [name],
  );
  if (!row) return null;
  return {
    name: String(row.name),
    accountId: row.account_id ? String(row.account_id) : null,
    allowDownload: allowValue(row.allow_download),
    pageId: row.page_id ? String(row.page_id) : null,
  };
}

export async function listFilePermissionsAsync(
  names: string[],
): Promise<Map<string, FilePermission>> {
  const result = new Map<string, FilePermission>();
  if (names.length === 0) return result;
  const unique = [...new Set(names)];
  const placeholders = unique.map(() => "?").join(", ");
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    `SELECT name, account_id, allow_download, page_id FROM file_permissions WHERE name IN (${placeholders})`,
    unique,
  );
  for (const row of rows) {
    result.set(String(row.name), {
      name: String(row.name),
      accountId: row.account_id ? String(row.account_id) : null,
      allowDownload: allowValue(row.allow_download),
      pageId: row.page_id ? String(row.page_id) : null,
    });
  }
  return result;
}

export async function setFilePermissionAsync(input: {
  name: string;
  accountId: string | null;
  pageId: string | null;
  allowDownload: boolean;
}): Promise<void> {
  const now = new Date().toISOString();
  await getAsyncDbAdapter().run(
    "INSERT INTO file_permissions (name, account_id, allow_download, page_id, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(name) DO UPDATE SET account_id = excluded.account_id, allow_download = excluded.allow_download, page_id = excluded.page_id, updated_at = excluded.updated_at",
    [
      input.name,
      input.accountId,
      input.allowDownload,
      input.pageId,
      now,
    ],
  );
}

/**
 * 禁止下载的文件只对文件上传者、页面成员与管理员放行；匿名访客一律不允许。
 * 返回被拒绝的存储名集合（批量查权限，页面角色按 pageId 缓存）。
 */
export async function deniedFileKeysAsync(
  account: Account | null,
  names: string[],
): Promise<Set<string>> {
  const denied = new Set<string>();
  const permissions = await listFilePermissionsAsync(names);
  const allowedByPage = new Map<string, boolean>();
  for (const [name, permission] of permissions) {
    if (permission.allowDownload) continue;
    if (account) {
      if (account.role === "owner") continue;
      if (permission.accountId && permission.accountId === account.id) continue;
      if (permission.pageId) {
        let allowed = allowedByPage.get(permission.pageId);
        if (allowed === undefined) {
          allowed = Boolean(await roleForPageAsync(account, permission.pageId));
          allowedByPage.set(permission.pageId, allowed);
        }
        if (allowed) continue;
      }
    }
    denied.add(name);
  }
  return denied;
}

/** 禁止下载的文件只对文件上传者、页面成员与管理员放行；
 * 匿名分享访客返回 true（应拦截）。 */
export async function fileDownloadDeniedAsync(
  request: Request,
  name: string,
): Promise<boolean> {
  const account = await accountForRequestAsync(request);
  return (await deniedFileKeysAsync(account, [name])).has(name);
}
