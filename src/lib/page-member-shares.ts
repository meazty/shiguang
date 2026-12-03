import { getAsyncDbAdapter } from "@/lib/db/client";
import { asyncGetPage } from "@/lib/pages-async";

/** 账号定向分享复用 page_permissions 的行，链接分享仍走 page_shares。 */
export type MemberShareRole = "viewer" | "commenter" | "editor";

export type MemberShareEntry = {
  accountId: string;
  username: string;
  name: string;
  role: MemberShareRole;
  createdAt: string;
};

export type SharedWithMePage = {
  pageId: string;
  title: string;
  icon: string | null;
  role: MemberShareRole;
  updatedAt: string;
  sharedAt: string;
  seenAt: string | null;
};

export async function listMemberSharesAsync(
  pageId: string,
): Promise<MemberShareEntry[]> {
  return getAsyncDbAdapter().all<MemberShareEntry>(
    `SELECT pp.account_id AS "accountId", a.username,
            COALESCE(NULLIF(a.display_name, ''), a.username) AS name,
            pp.role, pp.created_at AS "createdAt"
     FROM page_permissions pp
     JOIN accounts a ON a.id = pp.account_id
     WHERE pp.page_id = ? AND pp.role IN ('viewer', 'commenter', 'editor')
     ORDER BY pp.created_at ASC`,
    [pageId],
  );
}

export async function addMemberShareAsync(
  pageId: string,
  username: string,
  addedBy: string,
  role: MemberShareRole = "viewer",
): Promise<{ ok: true } | { error: string; status: number }> {
  const target = await getAsyncDbAdapter().get<{
    id: string;
    disabledAt: string | null;
  }>(
    `SELECT id, disabled_at AS "disabledAt" FROM accounts
     WHERE lower(username) = lower(?)`,
    [username.trim()],
  );
  if (!target) return { error: "未找到该用户", status: 404 };
  if (target.disabledAt) return { error: "该账号已停用", status: 400 };
  if (target.id === addedBy) return { error: "无需分享给自己", status: 400 };
  await getAsyncDbAdapter().run(
    `INSERT INTO page_permissions (page_id, account_id, role, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(page_id, account_id) DO UPDATE SET role = excluded.role
     WHERE page_permissions.role IN ('viewer', 'commenter', 'editor')`,
    [pageId, target.id, role, new Date().toISOString()],
  );
  return { ok: true };
}

export async function removeMemberShareAsync(
  pageId: string,
  accountId: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    `DELETE FROM page_permissions
     WHERE page_id = ? AND account_id = ? AND role IN ('viewer', 'commenter', 'editor')`,
    [pageId, accountId],
  );
}

export async function listSharedWithMeAsync(
  accountId: string,
): Promise<SharedWithMePage[]> {
  return getAsyncDbAdapter().all<SharedWithMePage>(
    `SELECT p.id AS "pageId", p.title, p.icon, pp.role,
            p.updated_at AS "updatedAt", pp.created_at AS "sharedAt",
            pp.seen_at AS "seenAt"
     FROM page_permissions pp
     JOIN pages p ON p.id = pp.page_id
     WHERE pp.account_id = ? AND pp.role IN ('viewer', 'commenter', 'editor')
       AND p.archived_at IS NULL
     ORDER BY pp.created_at DESC`,
    [accountId],
  );
}

export async function markMemberShareSeenAsync(
  pageId: string,
  accountId: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    `UPDATE page_permissions SET seen_at = ?
     WHERE page_id = ? AND account_id = ? AND seen_at IS NULL
       AND role IN ('viewer', 'commenter', 'editor')`,
    [new Date().toISOString(), pageId, accountId],
  );
}

export async function memberShareRoleAsync(
  pageId: string,
  accountId: string,
): Promise<MemberShareRole | null> {
  const row = await getAsyncDbAdapter().get<{ role: MemberShareRole }>(
    `SELECT role FROM page_permissions
     WHERE page_id = ? AND account_id = ? AND role IN ('viewer', 'commenter', 'editor')`,
    [pageId, accountId],
  );
  return row?.role ?? null;
}

/**
 * Resolves a member share inherited from the nearest ancestor that was
 * shared directly with the account, returning the page that grant lives on.
 */
export async function inheritedMemberShareAsync(
  pageId: string,
  accountId: string,
): Promise<{ role: MemberShareRole; sharedPageId: string } | null> {
  let cursor: string | null = pageId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const role = await memberShareRoleAsync(cursor, accountId);
    if (role) return { role, sharedPageId: cursor };
    const page = await asyncGetPage(cursor);
    cursor = page?.parentId ?? null;
  }
  return null;
}
