import { NextResponse } from "next/server";
import { denyWriteAsync, listPageOverrides, removePageOverride, setPageOverride } from "@/lib/permissions";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ pageId: string }> };
type Role = "viewer" | "commenter" | "editor" | "manager";

export async function GET(_request: Request, { params }: Params) {
  const { pageId } = await params;
  return NextResponse.json({ overrides: listPageOverrides(pageId) });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as { accountId?: string; role?: Role };
  if (!body.accountId || !body.role) return NextResponse.json({ error: "缺少账号或角色" }, { status: 400 });
  setPageOverride(pageId, body.accountId, body.role);
  return NextResponse.json({ overrides: listPageOverrides(pageId) });
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const accountId = new URL(request.url).searchParams.get("accountId") ?? "";
  if (accountId) removePageOverride(pageId, accountId);
  return NextResponse.json({ overrides: listPageOverrides(pageId) });
}
