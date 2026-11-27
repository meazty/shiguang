import { getAccount, accountForRequest, type Account } from "./accounts";
import { getDb } from "./db";
import { getPage } from "./pages";
import type { MemberRole } from "./members";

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
  const page = getPage(pageId);
  if (!page) return null;
  return roleForWorkspace(account, page.workspaceId ?? null);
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

export { getAccount };
