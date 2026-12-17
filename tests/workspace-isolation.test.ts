import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Adapter = {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
};

const now = new Date().toISOString();
let dir = "";
let db: Adapter;
let wsA = "";
let wsB = "";
let ownerId = "";
let memberId = "";

async function addAccount(id: string, role: "owner" | "member") {
  await db.run(
    "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES (?, ?, ?, 'x', 'x', ?, ?)",
    [id, id, id, role, now],
  );
  return id;
}

async function addMember(workspaceId: string, accountId: string) {
  await db.run(
    "INSERT INTO workspace_members (id, workspace_id, name, email, role, created_at, account_id) VALUES (?, ?, ?, '', 'manager', ?, ?)",
    [`wm-${workspaceId}-${accountId}`, workspaceId, accountId, now, accountId],
  );
}

async function addPage(id: string, workspaceId: string) {
  await db.run(
    "INSERT INTO pages (id, title, position, created_at, updated_at, workspace_id) VALUES (?, ?, '00000000', ?, ?, ?)",
    [id, id, now, now, workspaceId],
  );
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "shiguang-workspace-"));
  process.env.SHIGUANG_DB = path.join(dir, "shiguang.db");
  delete process.env.DATABASE_URL;
  delete process.env.SHIGUANG_DB_PROVIDER;
  delete process.env.SHIGUANG_PG_ENABLE;
  const { getAsyncDbAdapter } = await import("@/lib/db/client");
  db = getAsyncDbAdapter() as unknown as Adapter;
  const { createWorkspaceAsync, setActiveWorkspaceAsync } = await import(
    "@/lib/workspaces"
  );

  wsA = (await createWorkspaceAsync({ name: "空间 A" })).id;
  wsB = (await createWorkspaceAsync({ name: "空间 B" })).id;
  await addPage("p-a", wsA);
  await addPage("p-b", wsB);

  ownerId = await addAccount("owner-home", "owner");
  memberId = await addAccount("member-home", "member");
  await addMember(wsA, memberId);

  await setActiveWorkspaceAsync(wsB);
});

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* Windows file locks are best effort */
  }
});

describe("workspace home isolation", () => {
  it("shows only the active workspace for the owner", async () => {
    const { getAccountAsync } = await import("@/lib/accounts");
    const { activeWorkspacePagesAsync } = await import("@/lib/isolation");
    const { setActiveWorkspaceAsync } = await import("@/lib/workspaces");
    const owner = (await getAccountAsync(ownerId))!;

    expect((await activeWorkspacePagesAsync(owner)).map((page) => page.id)).toEqual([
      "p-b",
    ]);

    await setActiveWorkspaceAsync(wsA);
    expect((await activeWorkspacePagesAsync(owner)).map((page) => page.id)).toEqual([
      "p-a",
    ]);
  });

  it("falls back to a workspace the member can access and never leaks others", async () => {
    const { getAccountAsync } = await import("@/lib/accounts");
    const { activeWorkspacePagesAsync } = await import("@/lib/isolation");
    const { setActiveWorkspaceAsync } = await import("@/lib/workspaces");
    const member = (await getAccountAsync(memberId))!;

    await setActiveWorkspaceAsync(wsB);
    expect(
      (await activeWorkspacePagesAsync(member)).map((page) => page.id),
    ).toEqual(["p-a"]);

    await addMember(wsB, memberId);
    await setActiveWorkspaceAsync(wsB);
    expect(
      (await activeWorkspacePagesAsync(member)).map((page) => page.id),
    ).toEqual(["p-b"]);
  });
});
