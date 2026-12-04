import { NextResponse } from "next/server";
import { nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((node) => {
      if (!node || typeof node !== "object") return "";
      const item = node as { text?: string; content?: unknown };
      return `${item.text ?? ""}${textOf(item.content)}`;
    })
    .join(" ");
}

function docText(doc: string | null): string {
  if (!doc) return "";
  try {
    const blocks = JSON.parse(doc);
    const lines: string[] = [];
    const walk = (items: unknown) => {
      if (!Array.isArray(items)) return;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const block = raw as {
          content?: unknown;
          children?: unknown;
          props?: { caption?: unknown };
        };
        const text = textOf(block.content).trim();
        if (text) lines.push(text);
        if (typeof block.props?.caption === "string") {
          lines.push(block.props.caption);
        }
        walk(block.children);
      }
    };
    walk(blocks);
    return lines.join("\n");
  } catch {
    return "";
  }
}

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const pages = (await visiblePagesAsync(account))
    .filter((page) => !page.locked)
    .slice(0, 500);
  const ids = pages.map((page) => page.id);
  const docs = new Map<string, string>();
  if (ids.length > 0) {
    const rows = await getAsyncDbAdapter().all<{
      page_id: string;
      doc: string;
    }>(
      `SELECT page_id, doc FROM page_docs WHERE page_id IN (${ids
        .map(() => "?")
        .join(", ")})`,
      ids,
    );
    for (const row of rows) docs.set(row.page_id, row.doc);
  }
  return NextResponse.json({
    generatedAt: nowIso(),
    pages: pages.map((page) => ({
      id: page.id,
      title: page.title,
      icon: page.icon,
      parentId: page.parentId,
      workspaceId: page.workspaceId,
      tags: page.tags,
      updatedAt: page.updatedAt,
      text: docText(docs.get(page.id) ?? null).slice(0, 30_000),
    })),
  });
}
