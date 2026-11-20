import { NextResponse } from "next/server";
import { restoreVersion } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string; versionId: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { pageId, versionId } = await params;
  const doc = restoreVersion(pageId, versionId);
  if (!doc) return NextResponse.json({ error: "版本不存在" }, { status: 404 });
  return NextResponse.json({ doc });
}
