import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";
import { aiRateLimited } from "@/lib/ai-limit";
import { asyncGetDoc } from "@/lib/pages-async";
import { visiblePagesAsync } from "@/lib/isolation";
import { denyEntitlementAsync } from "@/lib/entitlement";

export const dynamic = "force-dynamic";

function countWords(json: string | null): number {
  if (!json) return 0;
  try {
    let total = 0;
    const visit = (value: unknown) => {
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (!value || typeof value !== "object") return;
      const node = value as { text?: unknown; content?: unknown; children?: unknown };
      if (typeof node.text === "string") {
        total += node.text.match(/[\u3400-\u9fff]/g)?.length ?? 0;
        total += node.text
          .replace(/[\u3400-\u9fff]/g, " ")
          .trim()
          .split(/\s+/)
          .filter(Boolean).length;
      }
      if (Array.isArray(node.content)) visit(node.content);
      if (Array.isArray(node.children)) visit(node.children);
    };
    visit(JSON.parse(json));
    return total;
  } catch {
    return 0;
  }
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const denied = await denyEntitlementAsync("ai.advanced");
  if (denied) return denied;
  const limited = aiRateLimited(account.id, "weekly", 10);
  if (limited) return limited;
  const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const pages = (await visiblePagesAsync(account)).filter(
    (page) => new Date(page.updatedAt).getTime() >= since,
  );
  if (pages.length === 0) {
    return NextResponse.json(
      { error: "最近 7 天还没有编辑页面" },
      { status: 400 },
    );
  }
  const tags = new Map<string, number>();
  let words = 0;
  for (const page of pages) {
    words += countWords(await asyncGetDoc(page.id));
    for (const tag of page.tags ?? []) {
      tags.set(tag, (tags.get(tag) ?? 0) + 1);
    }
  }
  const topTags = [...tags.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([tag]) => tag);
  const context = [
    `最近 7 天编辑了 ${pages.length} 个页面，约 ${words} 字。`,
    `页面：${pages
      .slice(0, 20)
      .map((page) => page.title.trim() || "未命名")
      .join("、")}`,
    topTags.length ? `常用标签：${topTags.join("、")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const text = await callAI(
      [
        {
          role: "system",
          content:
            "你是中文笔记的周回顾助手。用克制、具体的中文写 180-240 字的本周回顾：概括本周关注的主题、产出与值得下周继续的 1-2 件事。不要编造上下文没有的内容，不要用列表，不要加标题。",
        },
        { role: "user", content: context },
      ],
      { maxTokens: 4096, temperature: 0.5, accountId: account?.id,
    },
    );
    return NextResponse.json({ text });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
