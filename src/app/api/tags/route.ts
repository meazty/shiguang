import { NextResponse } from "next/server";
import { deleteTag, listTagStats, renameTag } from "@/lib/tags";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ tags: listTagStats() });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    from?: string;
    to?: string;
  };
  if (!body.from?.trim() || !body.to?.trim()) {
    return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  }
  const changed = renameTag(body.from, body.to);
  return NextResponse.json({ changed, tags: listTagStats() });
}

export async function DELETE(request: Request) {
  const tag = new URL(request.url).searchParams.get("tag")?.trim();
  if (!tag) {
    return NextResponse.json({ error: "缺少标签" }, { status: 400 });
  }
  const changed = deleteTag(tag);
  return NextResponse.json({ changed, tags: listTagStats() });
}
