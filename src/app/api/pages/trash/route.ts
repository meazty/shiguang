import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";
import { asyncPurgePage } from "@/lib/pages-async";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const pages = await visiblePagesAsync(account, true);
  const byId = new Map(pages.map((page) => [page.id, page]));
  const activeIds = new Set(
    pages.filter((page) => !page.archivedAt).map((page) => page.id),
  );
  const hasActiveDescendant = (pageId: string) => {
    for (const activeId of activeIds) {
      let cursor = byId.get(activeId)?.parentId ?? null;
      while (cursor) {
        if (cursor === pageId) return true;
        cursor = byId.get(cursor)?.parentId ?? null;
      }
    }
    return false;
  };

  let purged = 0;
  for (const page of pages) {
    if (!page.archivedAt) continue;
    if (!byId.has(page.id)) continue;
    if (hasActiveDescendant(page.id)) continue;
    await asyncPurgePage(page.id);
    purged += 1;
    pages.forEach((item) => {
      if (item.id === page.id) byId.delete(item.id);
    });
  }
  return NextResponse.json({ purged });
}
