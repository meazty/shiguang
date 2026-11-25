import { NextResponse } from "next/server";
import { archivePage, getDoc, listPages } from "@/lib/pages";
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

function emptyPages(): Page[] {
  const pages = listPages();
  const parents = new Set(
    pages.map((page) => page.parentId).filter((id): id is string => Boolean(id)),
  );
  const byId = new Map(pages.map((page) => [page.id, page]));

  return pages.filter((page) => {
    if (parents.has(page.id)) return false;
    if (page.cover || page.icon) return false;
    if (DATE_TITLE.test(page.title.trim())) return false;
    if (page.pinned) return false;

    let parentId = page.parentId;
    while (parentId) {
      const parent = byId.get(parentId);
      if (!parent) break;
      if (parent.title.trim() === "日记") return false;
      parentId = parent.parentId;
    }

    return !docHasContent(getDoc(page.id));
  });
}

function payload() {
  const pages = emptyPages();
  return {
    count: pages.length,
    pages: pages.map((page) => ({
      id: page.id,
      title: page.title.trim() || "未命名",
      updatedAt: page.updatedAt,
    })),
  };
}

export async function GET() {
  return NextResponse.json(payload());
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    ids?: string[];
  };
  const candidates = emptyPages();
  const selected = body.ids
    ? candidates.filter((page) => body.ids?.includes(page.id))
    : candidates;
  for (const page of selected) archivePage(page.id);
  return NextResponse.json({ archived: selected.length, ...payload() });
}
