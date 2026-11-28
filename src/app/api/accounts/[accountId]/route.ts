import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { getDb, getUploadsDir } from "@/lib/db";
import { deleteAccountObjects } from "@/lib/s3";
import { denyAdminAsync } from "@/lib/permissions";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ accountId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const { accountId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    disabled?: boolean;
  };
  const db = getAsyncDbAdapter();
  const row = await db.get<{ role?: string }>(
    "SELECT role FROM accounts WHERE id = ?",
    [accountId],
  );
  if (!row) {
    return NextResponse.json({ error: "账号不存在" }, { status: 404 });
  }
  if (row.role === "owner") {
    return NextResponse.json({ error: "不能禁用管理员账号" }, { status: 400 });
  }
  const disabledAt = body.disabled ? new Date().toISOString() : null;
  await db.run("UPDATE accounts SET disabled_at = ? WHERE id = ?", [
    disabledAt,
    accountId,
  ]);
  if (body.disabled) {
    await db.run("DELETE FROM auth_sessions WHERE account_id = ?", [accountId]);
  }
  return NextResponse.json({ ok: true, disabledAt });
}

export async function DELETE(request: Request, { params }: Params) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const { accountId } = await params;
  const db = getDb();
  const row = db
    .prepare("SELECT role FROM accounts WHERE id = ?")
    .get(accountId) as { role?: string } | undefined;
  if (!row) {
    return NextResponse.json({ error: "账号不存在" }, { status: 404 });
  }
  if (row.role === "owner") {
    return NextResponse.json({ error: "不能删除管理员账号" }, { status: 400 });
  }

  const workspaces = db
    .prepare("SELECT workspace_id FROM workspace_members WHERE account_id = ?")
    .all(accountId) as Array<{ workspace_id: string }>;
  for (const workspace of workspaces) {
    db.prepare("DELETE FROM pages WHERE workspace_id = ?").run(
      workspace.workspace_id,
    );
    db.prepare("DELETE FROM workspace_members WHERE workspace_id = ?").run(
      workspace.workspace_id,
    );
    db.prepare("DELETE FROM workspaces WHERE id = ?").run(
      workspace.workspace_id,
    );
  }
  db.prepare("DELETE FROM workspace_members WHERE account_id = ?").run(
    accountId,
  );
  db.prepare("DELETE FROM account_settings WHERE account_id = ?").run(
    accountId,
  );
  db.prepare("DELETE FROM notifications WHERE account_id = ?").run(accountId);
  db.prepare("DELETE FROM auth_sessions WHERE account_id = ?").run(accountId);
  db.prepare("DELETE FROM accounts WHERE id = ?").run(accountId);
  await fs.rm(getUploadsDir(accountId), { recursive: true, force: true });
  try {
    await deleteAccountObjects(accountId);
  } catch {
    /* S3 cleanup is best-effort */
  }
  return NextResponse.json({ ok: true });
}
