import { NextResponse } from "next/server";
import { streamAI } from "@/lib/ai";
import { getDoc, getPage } from "@/lib/pages";
import type { AIMessage } from "@/lib/ai";

export const dynamic = "force-dynamic";

type Params = { pageId: string; question: string; history?: AIMessage[] };

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((node) => {
      if (!node || typeof node !== "object") return "";
      const item = node as { text?: string; content?: unknown };
      return `${item.text ?? ""}${textOf(item.content)}`;
    })
    .join("");
}

function docText(doc: string | null): string {
  if (!doc) return "";
  try {
    const blocks = JSON.parse(doc) as unknown;
    const lines: string[] = [];
    function walk(items: unknown) {
      if (!Array.isArray(items)) return;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const block = raw as { content?: unknown; children?: unknown };
        const line = textOf(block.content).trim();
        if (line) lines.push(line);
        walk(block.children);
      }
    }
    walk(blocks);
    return lines.join("\n");
  } catch {
    return "";
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Params;
  const page = body.pageId ? getPage(body.pageId) : null;
  if (!page || !body.question?.trim()) {
    return NextResponse.json(
      { error: "缺少页面或问题" },
      { status: 400 },
    );
  }

  const pageText = docText(getDoc(page.id)).slice(0, 12000);
  const history = (body.history ?? [])
    .filter(
      (item) =>
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string",
    )
    .slice(-6);

  const messages: AIMessage[] = [
    {
      role: "system",
      content: `你是这篇笔记的阅读助手。只根据下面的页面内容回答；内容没有提及的事就直说不知道，不要编造。回答用简洁的中文，必要时分点。\n\n页面标题：${page.title || "未命名"}\n页面内容：\n${pageText || "（空页面）"}`,
    },
    ...history,
    { role: "user", content: body.question.trim() },
  ];

  try {
    const stream = await streamAI(messages, { maxTokens: 2048 });
    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
