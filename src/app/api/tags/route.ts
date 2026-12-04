import { NextResponse } from "next/server";
import { deleteTagAsync, listTagStatsAsync, renameTagAsync } from "@/lib/tags";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";
import { canEdit, roleForPageAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

async function scopedPages(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return null;
  return { account, pages: await visiblePagesAsync(account) };
}

async function editablePages(
  account: NonNullable<Awaited<ReturnType<typeof accountForRequestAsync>>>,
  pages: Awaited<ReturnType<typeof visiblePagesAsync>>,
) {
  const editable = [];
  for (const page of pages) {
    if (canEdit(await roleForPageAsync(account, page.id))) editable.push(page);
  }
  return editable;
}

export async function GET(request: Request) {
  const scoped = await scopedPages(request);
  if (!scoped) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  return NextResponse.json({ tags: await listTagStatsAsync(scoped.pages) });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    from?: string;
    to?: string;
  };
  if (!body.from?.trim() || !body.to?.trim()) {
    return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  }
  const scoped = await scopedPages(request);
  if (!scoped) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const pages = await editablePages(scoped.account, scoped.pages);
  const changed = await renameTagAsync(body.from, body.to, pages);
  return NextResponse.json({
    changed,
    tags: await listTagStatsAsync(scoped.pages),
  });
}

export async function DELETE(request: Request) {
  const tag = new URL(request.url).searchParams.get("tag")?.trim();
  if (!tag) {
    return NextResponse.json({ error: "缺少标签" }, { status: 400 });
  }
  const scoped = await scopedPages(request);
  if (!scoped) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const pages = await editablePages(scoped.account, scoped.pages);
  const changed = await deleteTagAsync(tag, pages);
  return NextResponse.json({
    changed,
    tags: await listTagStatsAsync(scoped.pages),
  });
}
