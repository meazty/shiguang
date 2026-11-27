import { NextResponse } from "next/server";
import { getShareForPage, revokeShare, upsertShare } from "@/lib/pages";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  return NextResponse.json({ share: getShareForPage(pageId) });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    permission?: "viewer" | "commenter";
    expiresAt?: string | null;
    accessKey?: string | null;
  };
  const share = upsertShare(pageId, body);
  return NextResponse.json({ share }, { status: 201 });
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  revokeShare(pageId);
  return NextResponse.json({ ok: true });
}
