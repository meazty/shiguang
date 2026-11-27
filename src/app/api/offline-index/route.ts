import { NextResponse } from "next/server";
import { getDoc, listPages } from "@/lib/pages";
import { nowIso } from "@/lib/db";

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

export async function GET() {
  const pages = listPages()
    .filter((page) => !page.locked)
    .slice(0, 500)
    .map((page) => ({
      id: page.id,
      title: page.title,
      icon: page.icon,
      parentId: page.parentId,
      workspaceId: page.workspaceId,
      tags: page.tags,
      updatedAt: page.updatedAt,
      text: docText(getDoc(page.id)).slice(0, 30_000),
    }));
  return NextResponse.json({ generatedAt: nowIso(), pages });
}
