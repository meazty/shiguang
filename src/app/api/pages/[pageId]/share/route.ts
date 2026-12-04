import { NextResponse } from "next/server";
import {
  asyncCreateShare,
  asyncListSharesForPage,
  asyncRevokeShareByToken,
  asyncUpdateShare,
} from "@/lib/pages-async";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  return NextResponse.json({ shares: await asyncListSharesForPage(pageId) });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    token?: string;
    permission?: "viewer" | "commenter";
    expiresAt?: string | null;
    accessKey?: string | null;
  };
  const share = body.token
    ? await asyncUpdateShare(body.token, pageId, body)
    : await asyncCreateShare(pageId, body);
  if (!share) {
    return NextResponse.json({ error: "分享链接不存在" }, { status: 404 });
  }
  const account = await accountForRequestAsync(request);
  await logAudit({
    action: body.token ? "page.share.link.update" : "page.share.link",
    target: pageId,
    detail: share.permission === "commenter" ? "可评论链接" : "只读链接",
    actor: account?.username,
  });
  return NextResponse.json(
    { share, shares: await asyncListSharesForPage(pageId) },
    { status: 201 },
  );
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!token) {
    return NextResponse.json({ error: "缺少 token" }, { status: 400 });
  }
  await asyncRevokeShareByToken(pageId, token);
  const account = await accountForRequestAsync(request);
  await logAudit({
    action: "page.share.link.revoke",
    target: pageId,
    actor: account?.username,
  });
  return NextResponse.json({ shares: await asyncListSharesForPage(pageId) });
}
