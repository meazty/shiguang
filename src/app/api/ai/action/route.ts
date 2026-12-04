import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncGetDoc, asyncGetPage } from "@/lib/pages-async";

export const dynamic = "force-dynamic";

type Action = "continue" | "polish" | "summary" | "translate" | "todos";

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

const PROMPTS: Record<Action, { system: string; user: (text: string) => string }> = {
  continue: {
    system:
      "你是中文笔记写作助手。延续已有内容的语气和主题，写 1-2 段自然的中文，不要重复原文，不要加标题，只输出正文。",
    user: (text) => `已有内容：\n${text}\n\n请接着往下写。`,
  },
  polish: {
    system:
      "你是中文文字编辑。保留原意和事实，只改写语句，使表达更顺、更克制。只输出改写后的文字，不要解释。",
    user: (text) => `需要润色的文字：\n${text}`,
  },
  summary: {
    system:
      "你是中文摘要助手。用 3-5 句话总结内容，保留关键结论与未完成事项，不要编造，不要加标题。",
    user: (text) => `需要总结的内容：\n${text}`,
  },
  translate: {
    system:
      "你是翻译助手。中文内容译成英文，英文内容译成中文；保留专有名词，只输出译文，不要解释。",
    user: (text) => text,
  },
  todos: {
    system:
      "你是任务整理助手。从内容里提取可执行的待办，每行一条，格式为「- [ ] 待办内容」。不要编造，不要输出其他文字。",
    user: (text) => `内容：\n${text}`,
  },
};

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as {
    action?: Action;
    text?: string;
    pageId?: string;
  };
  const action = body.action;
  if (!action || !PROMPTS[action]) {
    return NextResponse.json({ error: "未知的 AI 操作" }, { status: 400 });
  }
  let text = body.text?.trim() ?? "";
  if (!text && body.pageId && (await asyncGetPage(body.pageId))) {
    text = docText(await asyncGetDoc(body.pageId));
  }
  if (!text) {
    return NextResponse.json(
      { error: "请先选中文字，或让页面里有一些内容" },
      { status: 400 },
    );
  }
  const clipped = text.slice(-6000);
  try {
    const result = await callAI(
      [
        { role: "system", content: PROMPTS[action].system },
        { role: "user", content: PROMPTS[action].user(clipped) },
      ],
      { maxTokens: 2048, temperature: action === "translate" ? 0.2 : 0.6, accountId: account?.id,
    },
    );
    return NextResponse.json({ text: result });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
