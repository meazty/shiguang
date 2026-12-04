import { getDb, newId, nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type MemberRole = "viewer" | "commenter" | "editor" | "manager";
export type WorkspaceMember = {
  id: string;
  workspaceId: string;
  name: string;
  email: string;
  role: MemberRole;
  accountId: string | null;
  createdAt: string;
};

const ROLES = new Set<MemberRole>([
  "viewer",
  "commenter",
  "editor",
  "manager",
]);

export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  viewer: "查看",
  commenter: "评论",
  editor: "编辑",
  manager: "管理",
};

function asMember(row: Record<string, unknown>): WorkspaceMember {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    name: String(row.name ?? ""),
    email: String(row.email ?? ""),
    accountId: row.account_id ? String(row.account_id) : null,
    role: ROLES.has(String(row.role) as MemberRole)
      ? (String(row.role) as MemberRole)
      : "viewer",
    createdAt: String(row.created_at),
  };
}

export function listMembers(workspaceId: string): WorkspaceMember[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM workspace_members WHERE workspace_id = ? ORDER BY created_at ASC",
    )
    .all(workspaceId) as Record<string, unknown>[];
  return rows.map(asMember);
}

export function addMember(
  workspaceId: string,
  input: { name: string; email?: string; role?: MemberRole; accountId?: string | null },
): WorkspaceMember {
  const id = newId();
  getDb()
    .prepare(
      "INSERT INTO workspace_members (id, workspace_id, name, email, role, account_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      id,
      workspaceId,
      input.name.trim() || "未命名成员",
      input.email?.trim() ?? "",
      input.role && ROLES.has(input.role) ? input.role : "viewer",
      input.accountId ?? null,
      nowIso(),
    );
  return listMembers(workspaceId).find((member) => member.id === id)!;
}

export function updateMember(
  workspaceId: string,
  id: string,
  patch: { name?: string; email?: string; role?: MemberRole; accountId?: string | null },
): WorkspaceMember | null {
  const sets: string[] = [];
  const values: string[] = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name.trim() || "未命名成员");
  }
  if (patch.email !== undefined) {
    sets.push("email = ?");
    values.push(patch.email.trim());
  }
  if (patch.role !== undefined && ROLES.has(patch.role)) {
    sets.push("role = ?");
    values.push(patch.role);
  }
  if (patch.accountId !== undefined) {
    sets.push("account_id = ?");
    values.push(patch.accountId ?? "");
  }
  if (sets.length > 0) {
    getDb()
      .prepare(
        `UPDATE workspace_members SET ${sets.join(", ")} WHERE id = ? AND workspace_id = ?`,
      )
      .run(...values, id, workspaceId);
  }
  return listMembers(workspaceId).find((member) => member.id === id) ?? null;
}

export function removeMember(workspaceId: string, id: string): void {
  getDb()
    .prepare(
      "DELETE FROM workspace_members WHERE id = ? AND workspace_id = ?",
    )
    .run(id, workspaceId);
}

export async function listMembersAsync(
  workspaceId: string,
): Promise<WorkspaceMember[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM workspace_members WHERE workspace_id = ? ORDER BY created_at ASC",
    [workspaceId],
  );
  return rows.map(asMember);
}

export async function addMemberAsync(
  workspaceId: string,
  input: {
    name: string;
    email?: string;
    role?: MemberRole;
    accountId?: string | null;
  },
): Promise<WorkspaceMember> {
  const id = newId();
  await getAsyncDbAdapter().run(
    "INSERT INTO workspace_members (id, workspace_id, name, email, role, account_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [
      id,
      workspaceId,
      input.name.trim() || "未命名成员",
      input.email?.trim() ?? "",
      input.role && ROLES.has(input.role) ? input.role : "viewer",
      input.accountId ?? null,
      nowIso(),
    ],
  );
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM workspace_members WHERE id = ?",
    [id],
  );
  return asMember(row!);
}
export async function updateMemberAsync(
  workspaceId: string,
  id: string,
  patch: {
    name?: string;
    email?: string;
    role?: MemberRole;
    accountId?: string | null;
  },
): Promise<WorkspaceMember | null> {
  const sets: string[] = [];
  const values: Array<string | null> = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name.trim() || "未命名成员");
  }
  if (patch.email !== undefined) {
    sets.push("email = ?");
    values.push(patch.email.trim());
  }
  if (patch.role !== undefined && ROLES.has(patch.role)) {
    sets.push("role = ?");
    values.push(patch.role);
  }
  if (patch.accountId !== undefined) {
    sets.push("account_id = ?");
    values.push(patch.accountId ?? "");
  }
  if (sets.length > 0) {
    await getAsyncDbAdapter().run(
      `UPDATE workspace_members SET ${sets.join(", ")} WHERE id = ? AND workspace_id = ?`,
      [...values, id, workspaceId],
    );
  }
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM workspace_members WHERE id = ? AND workspace_id = ?",
    [id, workspaceId],
  );
  return row ? asMember(row) : null;
}

export async function removeMemberAsync(
  workspaceId: string,
  id: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "DELETE FROM workspace_members WHERE id = ? AND workspace_id = ?",
    [id, workspaceId],
  );
}