import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { getUploadsDir } from "@/lib/db";
import { deleteAccountObjects, readStorageConfigAsync } from "@/lib/s3";
import { denyAdminAsync } from "@/lib/permissions";
import { denyNewSeatAsync } from "@/lib/entitlement";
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
  const row = await db.get<{ role?: string; disabled_at?: string | null }>(
    "SELECT role, disabled_at FROM accounts WHERE id = ?",
    [accountId],
  );
  if (!row) {
    return NextResponse.json({ error: "账号不存在" }, { status: 404 });
  }
  if (row.role === "owner") {
    return NextResponse.json({ error: "不能禁用管理员账号" }, { status: 400 });
  }
  if (!body.disabled && row.disabled_at) {
    const seatDenied = await denyNewSeatAsync();
    if (seatDenied) return seatDenied;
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
  const db = getAsyncDbAdapter();
  const row = await db.get<{ role?: string }>(
    "SELECT role FROM accounts WHERE id = ?",
    [accountId],
  );
  if (!row) {
    return NextResponse.json({ error: "账号不存在" }, { status: 404 });
  }
  if (row.role === "owner") {
    return NextResponse.json({ error: "不能删除管理员账号" }, { status: 400 });
  }
  const storage = await readStorageConfigAsync(accountId);

  const workspaces = await db.all<{ workspace_id: string }>(
    "SELECT workspace_id FROM workspace_members WHERE account_id = ?",
    [accountId],
  );
  await db.transaction(async (tx) => {
    for (const workspace of workspaces) {
      await tx.run("DELETE FROM pages WHERE workspace_id = ?", [
        workspace.workspace_id,
      ]);
      await tx.run("DELETE FROM workspace_members WHERE workspace_id = ?", [
        workspace.workspace_id,
      ]);
      await tx.run("DELETE FROM workspaces WHERE id = ?", [
        workspace.workspace_id,
      ]);
    }
    await tx.run("DELETE FROM workspace_members WHERE account_id = ?", [
      accountId,
    ]);
    await tx.run("DELETE FROM account_settings WHERE account_id = ?", [
      accountId,
    ]);
    await tx.run("DELETE FROM notifications WHERE account_id = ?", [accountId]);
    await tx.run("DELETE FROM auth_sessions WHERE account_id = ?", [accountId]);
    await tx.run("DELETE FROM accounts WHERE id = ?", [accountId]);
  });
  await fs.rm(getUploadsDir(accountId), { recursive: true, force: true });
  try {
    await deleteAccountObjects(accountId, storage);
  } catch {
    /* S3 cleanup is best-effort */
  }
  return NextResponse.json({ ok: true });
}
