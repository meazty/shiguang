import { NextResponse } from "next/server";
import { streamAI, type AIMessage } from "@/lib/ai";
import { asyncGetDoc, asyncGetPage } from "@/lib/pages-async";
import { asyncSearchPages } from "@/lib/search-async";
import { accountForRequestAsync } from "@/lib/accounts";
import { aiRateLimited } from "@/lib/ai-limit";
import { visiblePagesAsync } from "@/lib/isolation";
import { denyPageReadAsync } from "@/lib/permissions";
import { denyEntitlementAsync } from "@/lib/entitlement";

export const dynamic = "force-dynamic";

type Body = {
  pageId?: string;
  question?: string;
  history?: AIMessage[];
  scope?: "page" | "all";
};

type Source = { id: string; title: string; snippet: string };

function inlineText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((node) => {
      if (!node || typeof node !== "object") return "";
      const item = node as { text?: string; content?: unknown };
      return `${item.text ?? ""}${inlineText(item.content)}`;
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
        const line = inlineText(block.content).trim();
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

function historyOf(items: AIMessage[] | undefined): AIMessage[] {
  return (items ?? [])
    .filter(
      (item) =>
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string",
    )
    .slice(-6);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Body;
  const question = body.question?.trim();
  if (!question) {
    return NextResponse.json({ error: "缺少问题" }, { status: 400 });
  }
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const limited = aiRateLimited(account.id, "ask", 20);
  if (limited) return limited;
  const scope = body.scope === "all" ? "all" : "page";
  if (scope === "all") {
    const denied = await denyEntitlementAsync("ai.advanced");
    if (denied) return denied;
  }

  const sources: Source[] = [];
  let system: string;

  if (scope === "all") {
    const visible = await visiblePagesAsync(account);
    const visibleIds = new Set(visible.map((page) => page.id));
    const candidates = (await asyncSearchPages(question, 10)).filter((page) =>
      visibleIds.has(page.id),
    );
    if (candidates.length < 3) {
      for (const page of visible.slice(0, 8)) {
        if (!candidates.some((item) => item.id === page.id)) {
          candidates.push({ ...page, snippet: null });
        }
      }
    }

    const parts: string[] = [];
    let budget = 14000;
    for (const page of candidates) {
      const text = docText(await asyncGetDoc(page.id)).trim();
      if (!text) continue;
      const chunk = `## ${page.title.trim() || "未命名"}\n${text.slice(0, 3000)}`;
      if (chunk.length > budget) break;
      parts.push(chunk);
      budget -= chunk.length;
      sources.push({
        id: page.id,
        title: page.title.trim() || "未命名",
        snippet: text.replace(/\s+/g, " ").slice(0, 140),
      });
      if (sources.length >= 8) break;
    }

    system = parts.length
      ? `你是用户全部笔记的问答助手。只根据下面提供的笔记回答，不要编造。每个关键结论后用 [页面标题] 标注来源；如果笔记里没有答案，直接说没有找到相关记录。回答用简洁中文，必要时分点。\n\n${parts.join("\n\n")}`
      : `用户问：${question}\n\n没有检索到相关笔记。请直接告诉用户没有找到相关记录，不要编造。`;
  } else {
    if (!body.pageId) {
      return NextResponse.json({ error: "缺少页面" }, { status: 400 });
    }
    const denied = await denyPageReadAsync(request, body.pageId);
    if (denied) return denied;
    const page = await asyncGetPage(body.pageId);
    if (!page) {
      return NextResponse.json({ error: "缺少页面" }, { status: 400 });
    }
    const pageDoc = docText(await asyncGetDoc(page.id));
    sources.push({
      id: page.id,
      title: page.title.trim() || "未命名",
      snippet: pageDoc.replace(/\s+/g, " ").slice(0, 140),
    });
    system = `你是这篇笔记的阅读助手。只根据下面的页面内容回答；内容没有提及的事就直说不知道，不要编造。回答用简洁的中文，必要时分点。\n\n页面标题：${page.title || "未命名"}\n页面内容：\n${pageDoc.slice(0, 12000) || "（空页面）"}`;
  }

  const messages: AIMessage[] = [
    { role: "system", content: system },
    ...historyOf(body.history),
    { role: "user", content: question },
  ];

  try {
    const upstream = await streamAI(messages, {
      maxTokens: 2048,
      accountId: account?.id,
    });
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ sources })}\n\n`),
        );
        const reader = upstream.getReader();
        const pump = async () => {
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              controller.enqueue(value);
            }
            controller.close();
          } catch (error) {
            controller.error(error);
          }
        };
        void pump();
      },
    });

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
