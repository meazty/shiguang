import { NextResponse } from "next/server";
import { getVersionDoc } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string; versionId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { pageId, versionId } = await params;
  const version = getVersionDoc(versionId);
  if (!version || version.pageId !== pageId) {
    return NextResponse.json({ error: "版本不存在" }, { status: 404 });
  }
  return NextResponse.json({ doc: version.doc });
}
