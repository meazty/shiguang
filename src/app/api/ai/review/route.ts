import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";
import { buildReviewAsync } from "@/lib/review";
import { visiblePagesAsync } from "@/lib/isolation";
import { denyEntitlementAsync } from "@/lib/entitlement";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  const denied = await denyEntitlementAsync("ai.advanced");
  if (denied) return denied;
  try {
    const pages = account ? await visiblePagesAsync(account) : undefined;
    const review = await buildReviewAsync(new Date(), pages);
    const context = [
      `日期：${review.dateLabel}`,
      `今天编辑了 ${review.stats.todayCount} 篇：${review.todayEdited.map((page) => page.title.trim() || "未命名").join("、") || "无"}`,
      `未完成待办：${review.todos.map((todo) => todo.text).join("；") || "无"}`,
      `昨天编辑了 ${review.stats.yesterdayCount} 篇：${review.yesterdayEdited.map((page) => page.title.trim() || "未命名").join("、") || "无"}`,
      review.randomPage
        ? `回顾一页：${review.randomPage.title.trim() || "未命名"}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    const text = await callAI(
      [
        {
          role: "system",
          content:
            "你是个人笔记应用的回顾助手。用克制、具体的中文写一段 120-180 字的今日回顾：总结今天在做什么、指出 1-2 个值得继续或收尾的点。不要编造上下文里没有的内容，不要用列表，不要加标题。",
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
