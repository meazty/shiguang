import { getDb, newId, nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type Workspace = {
  id: string;
  name: string;
  icon: string | null;
  description: string;
  createdAt: string;
};

type Row = Record<string, unknown>;

function asWorkspace(row: Row): Workspace {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    icon: row.icon ? String(row.icon) : null,
    description: String(row.description ?? ""),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export function listWorkspaces(): Workspace[] {
  const rows = getDb()
    .prepare("SELECT * FROM workspaces ORDER BY created_at ASC")
    .all() as Row[];
  return rows.map(asWorkspace);
}

export function getWorkspace(id: string): Workspace | null {
  const row = getDb()
    .prepare("SELECT * FROM workspaces WHERE id = ?")
    .get(id) as Row | undefined;
  return row ? asWorkspace(row) : null;
}

export function getDefaultWorkspace(): Workspace {
  const first = listWorkspaces()[0];
  if (first) return first;
  return createWorkspace({ name: "拾光" });
}

export function createWorkspace(input: {
  name: string;
  icon?: string | null;
  description?: string;
}): Workspace {
  const id = newId();
  getDb()
    .prepare(
      "INSERT INTO workspaces (id, name, icon, description, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      id,
      input.name.trim() || "未命名空间",
      input.icon ?? null,
      input.description ?? "",
      nowIso(),
    );
  return getWorkspace(id)!;
}

export function updateWorkspace(
  id: string,
  patch: { name?: string; icon?: string | null; description?: string },
): Workspace | null {
  const sets: string[] = [];
  const values: (string | null)[] = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name.trim() || "未命名空间");
  }
  if (patch.icon !== undefined) {
    sets.push("icon = ?");
    values.push(patch.icon);
  }
  if (patch.description !== undefined) {
    sets.push("description = ?");
    values.push(patch.description);
  }
  if (sets.length) {
    getDb()
      .prepare(`UPDATE workspaces SET ${sets.join(", ")} WHERE id = ?`)
      .run(...values, id);
  }
  return getWorkspace(id);
}
const ACTIVE_KEY = "active_workspace";

export function getActiveWorkspaceId(): string | null {
  const row = getDb()
    .prepare("SELECT value FROM meta WHERE key = ?")
    .get(ACTIVE_KEY) as { value?: string } | undefined;
  if (row?.value && getWorkspace(row.value)) return row.value;
  const first = listWorkspaces()[0];
  if (!first) return null;
  setActiveWorkspace(first.id);
  return first.id;
}

export function setActiveWorkspace(id: string): Workspace | null {
  const workspace = getWorkspace(id);
  if (!workspace) return null;
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(ACTIVE_KEY, id);
  return workspace;
}
export async function listWorkspacesAsync(): Promise<Workspace[]> {
  const rows = await getAsyncDbAdapter().all<Row>(
    "SELECT * FROM workspaces ORDER BY created_at ASC",
  );
  return rows.map(asWorkspace);
}

export async function createWorkspaceAsync(input: {
  name: string;
  icon?: string | null;
  description?: string;
}): Promise<Workspace> {
  const id = newId();
  await getAsyncDbAdapter().run(
    "INSERT INTO workspaces (id, name, icon, description, created_at) VALUES (?, ?, ?, ?, ?)",
    [
      id,
      input.name.trim() || "未命名空间",
      input.icon ?? null,
      input.description ?? "",
      nowIso(),
    ],
  );
  const row = await getAsyncDbAdapter().get<Row>(
    "SELECT * FROM workspaces WHERE id = ?",
    [id],
  );
  return asWorkspace(row!);
}

export async function getWorkspaceAsync(id: string): Promise<Workspace | null> {
  const row = await getAsyncDbAdapter().get<Row>(
    "SELECT * FROM workspaces WHERE id = ?",
    [id],
  );
  return row ? asWorkspace(row) : null;
}

export async function updateWorkspaceAsync(
  id: string,
  patch: { name?: string; icon?: string | null; description?: string },
): Promise<Workspace | null> {
  const sets: string[] = [];
  const values: (string | null)[] = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name.trim() || "未命名空间");
  }
  if (patch.icon !== undefined) {
    sets.push("icon = ?");
    values.push(patch.icon);
  }
  if (patch.description !== undefined) {
    sets.push("description = ?");
    values.push(patch.description);
  }
  if (sets.length) {
    await getAsyncDbAdapter().run(
      `UPDATE workspaces SET ${sets.join(", ")} WHERE id = ?`,
      [...values, id],
    );
  }
  return getWorkspaceAsync(id);
}

export async function setActiveWorkspaceAsync(
  id: string,
): Promise<Workspace | null> {
  const workspace = await getWorkspaceAsync(id);
  if (!workspace) return null;
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [ACTIVE_KEY, id],
  );
  return workspace;
}

export async function getActiveWorkspaceIdAsync(): Promise<string | null> {
  const db = getAsyncDbAdapter();
  const row = await db.get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [ACTIVE_KEY],
  );
  if (row?.value && (await getWorkspaceAsync(row.value))) return row.value;
  const first = (await listWorkspacesAsync())[0];
  if (!first) return null;
  await db.run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [ACTIVE_KEY, first.id],
  );
  return first.id;
}