import { NextResponse } from "next/server";
import { createVersion, getDoc, listVersions } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { pageId } = await params;
  return NextResponse.json({ versions: listVersions(pageId) });
}

export async function POST(_request: Request, { params }: Params) {
  const { pageId } = await params;
  const doc = getDoc(pageId);
  if (!doc) return NextResponse.json({ error: "文档为空" }, { status: 400 });
  const version = createVersion(pageId, doc);
  return NextResponse.json({ version }, { status: 201 });
}
