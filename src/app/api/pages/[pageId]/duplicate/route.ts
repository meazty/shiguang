import { NextResponse } from "next/server";
import { duplicatePage } from "@/lib/pages";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const page = duplicatePage(pageId);
  if (!page) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ page });
}
