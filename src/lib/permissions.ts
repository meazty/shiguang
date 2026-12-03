import { getAccount, accountForRequest, accountForRequestAsync, type Account } from "./accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { asyncGetPage } from "./pages-async";
import { getDb } from "./db";
import { getPage } from "./pages";
import type { MemberRole } from "./members";
type Role = MemberRole;

export type AccessRole = MemberRole | "owner";

export function roleForWorkspace(
  account: Account | null,
  workspaceId: string | null,
): AccessRole | null {
  if (!account) return null;
  if (account.role === "owner") return "owner";
  let target = workspaceId;
  if (!target) {
    const active = getDb()
      .prepare("SELECT value FROM meta WHERE key = 'active_workspace'")
      .get() as { value?: string } | undefined;
    target = active?.value ?? null;
  }
  if (!target) return null;
  const row = getDb()
    .prepare(
      "SELECT role FROM workspace_members WHERE workspace_id = ? AND account_id = ?",
    )
    .get(target, account.id) as { role?: string } | undefined;
  return (row?.role as AccessRole) ?? null;
}

export function roleForPage(
  account: Account | null,
  pageId: string,
): AccessRole | null {
  if (!account) return null;
  if (account.role === "owner") return "owner";
  let cursor: string | null = pageId;
  let inheritedWorkspace: string | null = null;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const row = getDb()
      .prepare(
        "SELECT role FROM page_permissions WHERE page_id = ? AND account_id = ?",
      )
      .get(cursor, account.id) as { role?: string } | undefined;
    if (row?.role) return row.role as AccessRole;
    const node = getPage(cursor);
    if (!inheritedWorkspace && node?.workspaceId) {
      inheritedWorkspace = node.workspaceId;
    }
    cursor = node?.parentId ?? null;
  }
  const page = getPage(pageId);
  if (!page) return null;
  return roleForWorkspace(
    account,
    page.workspaceId ?? inheritedWorkspace ?? null,
  );
}

export function canEdit(role: AccessRole | null): boolean {
  return role === "owner" || role === "editor" || role === "manager";
}

export function canComment(role: AccessRole | null): boolean {
  return canEdit(role) || role === "commenter";
}

/** Returns null when allowed, or a 403 response. */
export function denyWrite(request: Request, pageId?: string): Response | null {
  const account = accountForRequest(request);
  const role = pageId
    ? roleForPage(account, pageId)
    : roleForWorkspace(account, null);
  return canEdit(role)
    ? null
    : Response.json({ error: "当前账号没有写入权限" }, { status: 403 });
}

export function denyComment(request: Request, pageId: string): Response | null {
  const account = accountForRequest(request);
  return canComment(roleForPage(account, pageId))
    ? null
    : Response.json({ error: "当前账号没有评论权限" }, { status: 403 });
}

export function denyPageRead(
  request: Request,
  pageId: string,
): Response | null {
  const account = accountForRequest(request);
  if (!account) return Response.json({ error: "未登录" }, { status: 401 });
  return roleForPage(account, pageId)
    ? null
    : Response.json({ error: "not found" }, { status: 404 });
}

export function denyAdmin(request: Request): Response | null {
  const account = accountForRequest(request);
  if (!account) return Response.json({ error: "未登录" }, { status: 401 });
  return account.role === "owner"
    ? null
    : Response.json({ error: "仅管理员可访问" }, { status: 403 });
}

export { getAccount };

export function listPageOverrides(pageId: string): Array<{
  accountId: string;
  role: AccessRole;
}> {
  return getDb()
    .prepare(
      "SELECT account_id AS accountId, role FROM page_permissions WHERE page_id = ?",
    )
    .all(pageId) as Array<{ accountId: string; role: AccessRole }>;
}

export function setPageOverride(
  pageId: string,
  accountId: string,
  role: Role,
): void {
  getDb()
    .prepare(
      "INSERT INTO page_permissions (page_id, account_id, role, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(page_id, account_id) DO UPDATE SET role = excluded.role",
    )
    .run(pageId, accountId, role, new Date().toISOString());
}

export function removePageOverride(pageId: string, accountId: string): void {
  getDb()
    .prepare(
      "DELETE FROM page_permissions WHERE page_id = ? AND account_id = ?",
    )
    .run(pageId, accountId);
}
export async function listPageOverridesAsync(pageId: string): Promise<
  Array<{ accountId: string; role: AccessRole }>
> {
  return getAsyncDbAdapter().all<{ accountId: string; role: AccessRole }>(
    "SELECT account_id AS accountId, role FROM page_permissions WHERE page_id = ?",
    [pageId],
  );
}

export async function setPageOverrideAsync(
  pageId: string,
  accountId: string,
  role: Role,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "INSERT INTO page_permissions (page_id, account_id, role, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(page_id, account_id) DO UPDATE SET role = excluded.role",
    [pageId, accountId, role, new Date().toISOString()],
  );
}

export async function removePageOverrideAsync(
  pageId: string,
  accountId: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "DELETE FROM page_permissions WHERE page_id = ? AND account_id = ?",
    [pageId, accountId],
  );
}

export async function roleForWorkspaceAsync(
  account: Account | null,
  workspaceId: string | null,
): Promise<AccessRole | null> {
  if (!account) return null;
  if (account.role === "owner") return "owner";
  let target = workspaceId;
  if (!target) {
    const active = await getAsyncDbAdapter().get<{ value?: string }>(
      "SELECT value FROM meta WHERE key = 'active_workspace'",
    );
    target = active?.value ?? null;
  }
  if (!target) return null;
  const row = await getAsyncDbAdapter().get<{ role?: string }>(
    "SELECT role FROM workspace_members WHERE workspace_id = ? AND account_id = ?",
    [target, account.id],
  );
  return (row?.role as AccessRole) ?? null;
}

export async function roleForPageAsync(
  account: Account | null,
  pageId: string,
): Promise<AccessRole | null> {
  if (!account) return null;
  if (account.role === "owner") return "owner";
  let cursor: string | null = pageId;
  let inheritedWorkspace: string | null = null;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const row = await getAsyncDbAdapter().get<{ role?: string }>(
      "SELECT role FROM page_permissions WHERE page_id = ? AND account_id = ?",
      [cursor, account.id],
    );
    if (row?.role) return row.role as AccessRole;
    const node = await asyncGetPage(cursor);
    if (!inheritedWorkspace && node?.workspaceId) {
      inheritedWorkspace = node.workspaceId;
    }
    cursor = node?.parentId ?? null;
  }
  const page = await asyncGetPage(pageId);
  if (!page) return null;
  return roleForWorkspaceAsync(
    account,
    page.workspaceId ?? inheritedWorkspace ?? null,
  );
}

export async function denyWriteAsync(
  request: Request,
  pageId?: string,
): Promise<Response | null> {
  const account = await accountForRequestAsync(request);
  const role = pageId
    ? await roleForPageAsync(account, pageId)
    : await roleForWorkspaceAsync(account, null);
  return canEdit(role)
    ? null
    : Response.json({ error: "当前账号没有写入权限" }, { status: 403 });
}

export async function denyPageReadAsync(
  request: Request,
  pageId: string,
): Promise<Response | null> {
  const account = await accountForRequestAsync(request);
  if (!account) return Response.json({ error: "未登录" }, { status: 401 });
  return (await roleForPageAsync(account, pageId))
    ? null
    : Response.json({ error: "not found" }, { status: 404 });
}

export async function denyCommentAsync(
  request: Request,
  pageId: string,
): Promise<Response | null> {
  const account = await accountForRequestAsync(request);
  return canComment(await roleForPageAsync(account, pageId))
    ? null
    : Response.json({ error: "当前账号没有评论权限" }, { status: 403 });
}

export async function denyAdminAsync(
  request: Request,
): Promise<Response | null> {
  const account = await accountForRequestAsync(request);
  if (!account) return Response.json({ error: "未登录" }, { status: 401 });
  return account.role === "owner"
    ? null
    : Response.json({ error: "仅管理员可访问" }, { status: 403 });
}