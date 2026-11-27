import { NextResponse } from "next/server";
import { getDoc } from "@/lib/pages";
import { asyncSearchPages } from "@/lib/search-async";
import { accountForRequestAsync } from "@/lib/accounts";
import { accessibleWorkspaceIdsAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? "";
  const tag = url.searchParams.get("tag")?.trim() ?? "";
  const before = url.searchParams.get("before")?.trim() ?? "";
  const after = url.searchParams.get("after")?.trim() ?? "";
  const has = url.searchParams.get("has")?.trim() ?? "";

  let pages = await asyncSearchPages(
    query || (tag || before || after || has ? "" : query),
    120,
  );
  const account = await accountForRequestAsync(request);
  if (account && account.role !== "owner") {
    const ids = new Set(await accessibleWorkspaceIdsAsync(account));
    pages = pages.filter(
      (page) => page.workspaceId && ids.has(page.workspaceId),
    );
  }

  if (tag) {
    pages = pages.filter((page) => page.tags.includes(tag));
  }
  if (before) {
    const time = new Date(`${before}T23:59:59`).getTime();
    if (!Number.isNaN(time)) {
      pages = pages.filter(
        (page) => new Date(page.updatedAt).getTime() <= time,
      );
    }
  }
  if (after) {
    const time = new Date(`${after}T00:00:00`).getTime();
    if (!Number.isNaN(time)) {
      pages = pages.filter(
        (page) => new Date(page.updatedAt).getTime() >= time,
      );
    }
  }
  if (has === "image") {
    pages = pages.filter((page) => {
      if (page.cover) return true;
      const doc = getDoc(page.id);
      return Boolean(doc?.includes('"type":"image"'));
    });
  }

  return NextResponse.json({ pages: pages.slice(0, 40) });
}
