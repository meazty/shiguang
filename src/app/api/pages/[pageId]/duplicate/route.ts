import { NextResponse } from "next/server";
import { duplicatePage } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { pageId } = await params;
  const page = duplicatePage(pageId);
  if (!page) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ page });
}
