import { NextResponse } from "next/server";
import { deleteTagAsync, listTagStatsAsync, renameTagAsync } from "@/lib/tags";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

async function scopedPages(request: Request) {
  const account = await accountForRequestAsync(request);
  return account ? visiblePagesAsync(account) : undefined;
}

export async function GET(request: Request) {
  const pages = await scopedPages(request);
  return NextResponse.json({ tags: await listTagStatsAsync(pages) });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    from?: string;
    to?: string;
  };
  if (!body.from?.trim() || !body.to?.trim()) {
    return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  }
  const pages = await scopedPages(request);
  const changed = await renameTagAsync(body.from, body.to, pages);
  return NextResponse.json({
    changed,
    tags: await listTagStatsAsync(pages),
  });
}

export async function DELETE(request: Request) {
  const tag = new URL(request.url).searchParams.get("tag")?.trim();
  if (!tag) {
    return NextResponse.json({ error: "缺少标签" }, { status: 400 });
  }
  const pages = await scopedPages(request);
  const changed = await deleteTagAsync(tag, pages);
  return NextResponse.json({
    changed,
    tags: await listTagStatsAsync(pages),
  });
}
