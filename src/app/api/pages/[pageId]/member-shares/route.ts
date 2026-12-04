import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import { MEMBER_ROLE_LABELS } from "@/lib/members";
import { denyWriteAsync } from "@/lib/permissions";
import {
  addMemberShareAsync,
  listMemberSharesAsync,
  removeMemberShareAsync,
  type MemberShareRole,
} from "@/lib/page-member-shares";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  return NextResponse.json({ members: await listMemberSharesAsync(pageId) });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    username?: string;
    role?: MemberShareRole;
  };
  const username = body.username?.trim();
  if (!username) {
    return NextResponse.json({ error: "请输入用户名" }, { status: 400 });
  }
  const role: MemberShareRole =
    body.role === "editor"
      ? "editor"
      : body.role === "commenter"
        ? "commenter"
        : "viewer";
  const result = await addMemberShareAsync(pageId, username, account.id, role);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  await logAudit({
    action: "page.share.member",
    target: pageId,
    detail: `${username}（${MEMBER_ROLE_LABELS[role]}）`,
    actor: account.username,
  });
  return NextResponse.json(
    { members: await listMemberSharesAsync(pageId) },
    { status: 201 },
  );
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const accountId = new URL(request.url).searchParams.get("accountId") ?? "";
  const account = await accountForRequestAsync(request);
  if (accountId) {
    const before = (await listMemberSharesAsync(pageId)).find(
      (item) => item.accountId === accountId,
    );
    await removeMemberShareAsync(pageId, accountId);
    await logAudit({
      action: "page.share.member.remove",
      target: pageId,
      detail: before ? `${before.name}（${MEMBER_ROLE_LABELS[before.role]}）` : accountId,
      actor: account?.username,
    });
  }
  return NextResponse.json({ members: await listMemberSharesAsync(pageId) });
}
