import { NextResponse } from "next/server";
import { asyncGetShareForPage, asyncRevokeShare, asyncUpsertShare } from "@/lib/pages-async";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  return NextResponse.json({ share: await asyncGetShareForPage(pageId) });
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
  const share = await asyncUpsertShare(pageId, body);
  return NextResponse.json({ share }, { status: 201 });
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  await asyncRevokeShare(pageId);
  return NextResponse.json({ ok: true });
}
