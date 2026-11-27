import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { listRecentPages, type SearchHit } from "@/lib/pages";
import { asyncSearchPages } from "@/lib/search-async";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

function parseIds(text: string): string[] {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[0]);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (!query) return NextResponse.json({ pages: [], semantic: false });

  const found = new Map<string, SearchHit>();
  for (const page of await asyncSearchPages(query, 40)) found.set(page.id, page);
  if (found.size < 2) {
    for (const term of query.split(/[\s,，、]+/).filter(Boolean)) {
      for (const page of await asyncSearchPages(term, 20)) found.set(page.id, page);
      if (found.size >= 12) break;
    }
  }
  if (found.size < 2) {
    for (const page of listRecentPages(40)) {
      if (!found.has(page.id)) found.set(page.id, { ...page, snippet: null });
    }
  }
  const candidates = [...found.values()].slice(0, 40);

  const lines = candidates
    .slice(0, 40)
    .map(
      (page) =>
        `[${page.id}] ${page.title.trim() || "未命名"} — ${(page.snippet ?? "").slice(0, 220)}`,
    )
    .join("\n");

  try {
    const account = await accountForRequestAsync(request);
    const answer = await callAI(
      [
        {
          role: "system",
          content:
            "你是笔记应用的语义搜索排序器。根据用户查询，从候选页面中挑出真正相关的页面，按相关度从高到低返回页面 id 的 JSON 数组。最多 10 个，不要输出解释，没有相关页面就返回 []。",
        },
        {
          role: "user",
          content: `查询：${query}\n\n候选页面：\n${lines}`,
        },
      ],
      { maxTokens: 500, temperature: 0.1 },
    );
    const ids = parseIds(answer);
    const byId = new Map(candidates.map((page) => [page.id, page]));
    const ranked: SearchHit[] = ids
      .map((id) => byId.get(id))
      .filter((page): page is SearchHit => Boolean(page))
      .slice(0, 10);
    return NextResponse.json({
      pages: ranked.length > 0 ? ranked : candidates.slice(0, 10),
      semantic: ranked.length > 0,
    });
  } catch {
    return NextResponse.json({ pages: candidates.slice(0, 10), semantic: false });
  }
}
