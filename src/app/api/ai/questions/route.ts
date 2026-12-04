import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncGetDoc, asyncGetPage } from "@/lib/pages-async";
import { getAICacheAsync, setAICacheAsync } from "@/lib/ai-cache";

export const dynamic = "force-dynamic";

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
    const walk = (items: unknown) => {
      if (!Array.isArray(items)) return;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const block = raw as { content?: unknown; children?: unknown };
        const line = textOf(block.content).trim();
        if (line) lines.push(line);
        walk(block.children);
      }
    };
    walk(blocks);
    return lines.join("\n");
  } catch {
    return "";
  }
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
  };
  if (!body.pageId) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }
  const page = await asyncGetPage(body.pageId);
  if (!page) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }
  const cacheKey = `questions:${body.pageId}:${page.updatedAt}`;
  const cached = await getAICacheAsync(cacheKey);
  if (cached) {
    try {
      return NextResponse.json({ questions: JSON.parse(cached) as string[] });
    } catch {
      /* fall through */
    }
  }
  const text = docText(await asyncGetDoc(body.pageId)).slice(0, 6000);
  if (!text.trim()) {
    return NextResponse.json({ questions: [] });
  }
  try {
    const raw = await callAI(
      [
        {
          role: "system",
          content:
            "你是中文笔记阅读助手。根据页面内容提出 4 个读者可能接下来会问的问题，具体、简短（每条 20 字内），不要编造内容，只输出 JSON 字符串数组，不要 Markdown。",
        },
        { role: "user", content: `页面内容：\n${text}\n\n请输出 4 个问题。` },
      ],
      { maxTokens: 800, temperature: 0.5, accountId: account?.id,
    },
    );
    const cleaned = raw
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned) as unknown;
    const questions = Array.isArray(parsed)
      ? parsed
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 4)
      : [];
    await setAICacheAsync(cacheKey, JSON.stringify(questions));
    return NextResponse.json({ questions });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
