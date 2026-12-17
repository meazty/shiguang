import { getDb } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";
import type { Account } from "./accounts";
import { addMember, addMemberAsync } from "./members";
import { listPages } from "./pages";
import { asyncListPages, asyncListPagesForWorkspaces } from "./pages-async";
import type { Page } from "./types";
import { createWorkspace, createWorkspaceAsync, getActiveWorkspaceIdAsync, listWorkspaces, listWorkspacesAsync, type Workspace } from "./workspaces";

export function accessibleWorkspaceIds(account: Account): string[] {
  if (account.role === "owner") return listWorkspaces().map((item) => item.id);
  const rows = getDb()
    .prepare(
      "SELECT workspace_id FROM workspace_members WHERE account_id = ?",
    )
    .all(account.id) as Array<{ workspace_id: string }>;
  return rows.map((row) => row.workspace_id);
}

export function ensurePersonalWorkspace(account: Account): string {
  const ids = accessibleWorkspaceIds(account);
  if (ids.length > 0) return ids[0];
  const workspace = createWorkspace({ name: `${account.displayName || account.username} 的空间` });
  addMember(workspace.id, {
    name: account.displayName || account.username,
    role: "manager",
    accountId: account.id,
  });
  return workspace.id;
}

export function accessibleWorkspaces(account: Account): Workspace[] {
  const ids = new Set(accessibleWorkspaceIds(account));
  if (ids.size === 0) {
    ensurePersonalWorkspace(account);
    return listWorkspaces().filter((item) =>
      accessibleWorkspaceIds(account).includes(item.id),
    );
  }
  return listWorkspaces().filter((item) => ids.has(item.id));
}

export function visiblePages(account: Account): Page[] {
  if (account.role === "owner") return listPages();
  const ids = new Set(accessibleWorkspaceIds(account));
  if (ids.size === 0) {
    ensurePersonalWorkspace(account);
    return [];
  }
  return listPages().filter(
    (page) => page.workspaceId && ids.has(page.workspaceId),
  );
}

export function defaultWorkspaceFor(account: Account): Workspace {
  const workspace = accessibleWorkspaces(account)[0];
  if (workspace) return workspace;
  const id = ensurePersonalWorkspace(account);
  return listWorkspaces().find((item) => item.id === id)!;
}

export async function visiblePagesAsync(
  account: Account,
  includeArchived = false,
): Promise<Page[]> {
  if (account.role === "owner") {
    return asyncListPages(undefined, includeArchived);
  }
  let ids = await accessibleWorkspaceIdsAsync(account);
  if (ids.length === 0) {
    const created = await accessibleWorkspacesAsync(account);
    ids = created.map((workspace) => workspace.id);
  }
  return asyncListPagesForWorkspaces(ids, includeArchived);
}
export async function accessibleWorkspacesAsync(
  account: Account,
): Promise<Workspace[]> {
  if (account.role === "owner") return listWorkspacesAsync();
  const rows = await getAsyncDbAdapter().all<{ workspace_id: string }>(
    "SELECT workspace_id FROM workspace_members WHERE account_id = ?",
    [account.id],
  );
  const ids = new Set(rows.map((row) => row.workspace_id));
  if (ids.size === 0) {
    const workspace = await createWorkspaceAsync({
      name: `${account.displayName || account.username} 的空间`,
    });
    await addMemberAsync(workspace.id, {
      name: account.displayName || account.username,
      role: "manager",
      accountId: account.id,
    });
    return [workspace];
  }
  const all = await listWorkspacesAsync();
  return all.filter((workspace) => ids.has(workspace.id));
}
export async function defaultWorkspaceForAsync(
  account: Account,
): Promise<Workspace> {
  const workspaces = await accessibleWorkspacesAsync(account);
  if (workspaces[0]) return workspaces[0];
  const workspace = await createWorkspaceAsync({
    name: `${account.displayName || account.username} 的空间`,
  });
  await addMemberAsync(workspace.id, {
    name: account.displayName || account.username,
    role: "manager",
    accountId: account.id,
  });
  return workspace;
}
export async function accessibleWorkspaceIdsAsync(
  account: Account,
): Promise<string[]> {
  if (account.role === "owner") {
    return (await listWorkspacesAsync()).map((item) => item.id);
  }
  const rows = await getAsyncDbAdapter().all<{ workspace_id: string }>(
    "SELECT workspace_id FROM workspace_members WHERE account_id = ?",
    [account.id],
  );
  return rows.map((row) => row.workspace_id);
}

/** Workspace a new page should land in for this account. */
export async function activeWorkspaceForAsync(
  account: Account,
): Promise<string | null> {
  const ids = await accessibleWorkspaceIdsAsync(account);
  const active = await getActiveWorkspaceIdAsync();
  if (active && ids.includes(active)) return active;
  if (ids[0]) return ids[0];
  const created = await accessibleWorkspacesAsync(account);
  return created[0]?.id ?? null;
}

/** Pages that belong to the account's currently active workspace only. */
export async function activeWorkspacePagesAsync(
  account: Account,
  includeArchived = false,
): Promise<Page[]> {
  const workspaceId = await activeWorkspaceForAsync(account);
  if (!workspaceId) return [];
  return asyncListPages(workspaceId, includeArchived);
}