import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";
import { aiRateLimited } from "@/lib/ai-limit";
import { listInboxAsync } from "@/lib/inbox";
import { denyEntitlementAsync } from "@/lib/entitlement";

export const dynamic = "force-dynamic";

type Result = {
  title?: unknown;
  summary?: unknown;
  todos?: unknown;
  tags?: unknown;
  groups?: unknown;
};

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim().slice(0, 200) : fallback;
}

function stringList(value: unknown, limit = 8): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, limit)
    : [];
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const denied = await denyEntitlementAsync("ai.advanced");
  if (denied) return denied;
  const limited = aiRateLimited(account.id, "inbox", 10);
  if (limited) return limited;
  const items = await listInboxAsync(account.id);
  if (items.length === 0) {
    return NextResponse.json({ error: "收集箱是空的" }, { status: 400 });
  }
  const content = items
    .map((item, index) => `${index + 1}. ${item.content}`)
    .join("\n")
    .slice(0, 8000);

  try {
    const raw = await callAI(
      [
        {
          role: "system",
          content:
            "你是中文笔记整理助手。把收集箱里的零散记录整理成可执行的主题与待办。只输出 JSON，不要 Markdown 代码围栏。字段：title（页面标题，20字内）、summary（2-3句摘要）、todos（字符串数组，最多6条）、tags（字符串数组，最多5个）、groups（数组，每项 {title, items: 字符串数组}）。不要编造记录里没有的事实。",
        },
        {
          role: "user",
          content: `收集箱内容：\n${content}\n\n请输出 JSON。`,
        },
      ],
      { maxTokens: 1600, temperature: 0.3, accountId: account.id },
    );
    const cleaned = raw
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Result;
    return NextResponse.json({
      title: text(parsed.title, "收集箱整理"),
      summary: text(parsed.summary, ""),
      todos: stringList(parsed.todos),
      tags: stringList(parsed.tags, 5),
      groups: Array.isArray(parsed.groups)
        ? parsed.groups
            .slice(0, 6)
            .map((group) => {
              const item = group as { title?: unknown; items?: unknown };
              return {
                title: text(item.title),
                items: stringList(item.items, 10),
              };
            })
            .filter((group) => group.title || group.items.length > 0)
        : [],
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
