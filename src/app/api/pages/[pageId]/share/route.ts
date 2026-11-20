import { NextResponse } from "next/server";
import { createShare, getShareForPage, revokeShare } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { pageId } = await params;
  return NextResponse.json({ share: getShareForPage(pageId) });
}

export async function POST(_request: Request, { params }: Params) {
  const { pageId } = await params;
  const share = createShare(pageId);
  return NextResponse.json({ share }, { status: 201 });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { pageId } = await params;
  revokeShare(pageId);
  return NextResponse.json({ ok: true });
}
