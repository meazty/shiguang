import { NextResponse } from "next/server";
import { getAccountAsync, accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import {
  denyPageReadAsync,
  denyWriteAsync,
  listPageOverridesAsync,
  removePageOverrideAsync,
  roleForPageAsync,
  setPageOverrideAsync,
} from "@/lib/permissions";
import { MEMBER_ROLE_LABELS, type MemberRole } from "@/lib/members";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ pageId: string }> };
type Role = MemberRole;

async function describe(accountId: string, role: string): Promise<string> {
  const account = await getAccountAsync(accountId);
  const name = account?.displayName?.trim() || account?.username || accountId;
  return `${name}（${MEMBER_ROLE_LABELS[role as MemberRole] ?? role}）`;
}

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  return NextResponse.json({ overrides: await listPageOverridesAsync(pageId) });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const actor = await accountForRequestAsync(request);
  const actorRole = await roleForPageAsync(actor, pageId);
  if (actorRole !== "owner" && actorRole !== "manager") {
    return NextResponse.json({ error: "仅管理员可管理页面权限" }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    accountId?: string;
    role?: Role;
  };
  if (!body.accountId || !body.role) {
    return NextResponse.json({ error: "缺少账号或角色" }, { status: 400 });
  }
  const target = await getAccountAsync(body.accountId);
  if (!target) return NextResponse.json({ error: "账号不存在" }, { status: 404 });
  await setPageOverrideAsync(pageId, body.accountId, body.role);
  await logAudit({
    action: "page.permission.set",
    target: pageId,
    detail: await describe(body.accountId, body.role),
    actor: actor?.username,
  });
  return NextResponse.json({ overrides: await listPageOverridesAsync(pageId) });
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const actor = await accountForRequestAsync(request);
  const actorRole = await roleForPageAsync(actor, pageId);
  if (actorRole !== "owner" && actorRole !== "manager") {
    return NextResponse.json({ error: "仅管理员可管理页面权限" }, { status: 403 });
  }
  const accountId = new URL(request.url).searchParams.get("accountId") ?? "";
  if (accountId) {
    const before = (await listPageOverridesAsync(pageId)).find(
      (item) => item.accountId === accountId,
    );
    await removePageOverrideAsync(pageId, accountId);
    await logAudit({
      action: "page.permission.remove",
      target: pageId,
      detail: before
        ? await describe(accountId, before.role)
        : accountId,
      actor: actor?.username,
    });
  }
  return NextResponse.json({ overrides: await listPageOverridesAsync(pageId) });
}
