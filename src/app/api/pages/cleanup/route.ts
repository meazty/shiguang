import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";
import { asyncGetDoc } from "@/lib/pages-async";
import { asyncArchivePage } from "@/lib/pages-async";
import type { Page } from "@/lib/types";

export const dynamic = "force-dynamic";

function textOf(content: unknown): boolean {
  if (!Array.isArray(content)) return false;
  return content.some((node) => {
    if (!node || typeof node !== "object") return false;
    const item = node as { text?: string; content?: unknown };
    if (item.text?.trim()) return true;
    return textOf(item.content);
  });
}

function docHasContent(doc: string | null): boolean {
  if (!doc) return false;
  try {
    const blocks = JSON.parse(doc) as unknown;
    function walk(items: unknown): boolean {
      if (!Array.isArray(items)) return false;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const block = raw as {
          content?: unknown;
          children?: unknown;
          props?: { url?: string; src?: string };
        };
        if (textOf(block.content)) return true;
        if (block.props?.url?.trim() || block.props?.src?.trim()) return true;
        if (walk(block.children)) return true;
      }
      return false;
    }
    return walk(blocks);
  } catch {
    return true;
  }
}

const DATE_TITLE = /^\d{4}-\d{2}-\d{2}$/;

async function emptyPages(account: Awaited<ReturnType<typeof accountForRequestAsync>>) {
  if (!account) return [] as Page[];
  const pages = (await visiblePagesAsync(account)).filter(
    (page) => !page.archivedAt,
  );
  const parents = new Set(
    pages.map((page) => page.parentId).filter((id): id is string => Boolean(id)),
  );
  const byId = new Map(pages.map((page) => [page.id, page]));
  const result: Page[] = [];

  for (const page of pages) {
    if (parents.has(page.id)) continue;
    if (page.cover || page.icon) continue;
    if (DATE_TITLE.test(page.title.trim())) continue;
    if (page.pinned) continue;

    let parentId = page.parentId;
    let daily = false;
    while (parentId) {
      const parent = byId.get(parentId);
      if (!parent) break;
      if (parent.title.trim() === "日记") {
        daily = true;
        break;
      }
      parentId = parent.parentId;
    }
    if (daily) continue;

    if (!docHasContent(await asyncGetDoc(page.id))) result.push(page);
  }
  return result;
}

async function payload(account: Awaited<ReturnType<typeof accountForRequestAsync>>) {
  const pages = await emptyPages(account);
  return {
    count: pages.length,
    pages: pages.map((page) => ({
      id: page.id,
      title: page.title.trim() || "未命名",
      updatedAt: page.updatedAt,
    })),
  };
}

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  return NextResponse.json(await payload(account));
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "需要登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    ids?: string[];
  };
  const candidates = await emptyPages(account);
  const selected = body.ids
    ? candidates.filter((page) => body.ids?.includes(page.id))
    : candidates;
  for (const page of selected) await asyncArchivePage(page.id, true);
  return NextResponse.json({
    archived: selected.length,
    ...(await payload(account)),
  });
}
