import { getAsyncDbAdapter } from "@/lib/db/client";
import type { Account } from "@/lib/accounts";
import { canEdit, roleForWorkspaceAsync } from "@/lib/permissions";
import type { CustomTemplate } from "@/lib/page-templates";

export async function defaultWorkspaceId(
  account: Account,
): Promise<string | null> {
  const adapter = getAsyncDbAdapter();
  if (account.role === "owner") {
    const meta = await adapter.get<{ value?: string }>(
      "SELECT value FROM meta WHERE key = 'active_workspace'",
    );
    if (meta?.value) {
      const exists = await adapter.get<{ id: string }>(
        "SELECT id FROM workspaces WHERE id = ?",
        [meta.value],
      );
      if (exists) return exists.id;
    }
    const first = await adapter.get<{ id: string }>(
      "SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1",
    );
    return first?.id ?? null;
  }
  const membership = await adapter.get<{ workspace_id: string }>(
    "SELECT workspace_id FROM workspace_members WHERE account_id = ? ORDER BY created_at ASC LIMIT 1",
    [account.id],
  );
  return membership?.workspace_id ?? null;
}

export async function resolveTemplateWorkspace(
  account: Account,
  requested: string | null | undefined,
): Promise<{ workspaceId: string | null } | { status: number; error: string }> {
  const workspaceId = requested?.trim() || (await defaultWorkspaceId(account));
  if (!workspaceId) return { workspaceId: null };
  const role = await roleForWorkspaceAsync(account, workspaceId);
  if (!role) return { status: 403, error: "当前账号没有该工作空间的访问权限" };
  return { workspaceId };
}

export async function canWriteTemplateWorkspace(
  account: Account,
  workspaceId: string | null,
): Promise<boolean> {
  if (!workspaceId) return account.role === "owner";
  return canEdit(await roleForWorkspaceAsync(account, workspaceId));
}

export async function canDeleteTemplate(
  account: Account,
  template: CustomTemplate,
): Promise<boolean> {
  if (account.role === "owner") return true;
  if (template.marketPackId) return false;
  if (template.createdBy === account.id) return true;
  if (template.workspaceId) {
    return canEdit(await roleForWorkspaceAsync(account, template.workspaceId));
  }
  return false;
}
