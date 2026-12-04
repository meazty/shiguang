import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncGetDoc, asyncGetPage } from "@/lib/pages-async";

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
        const line = textOf(block.content).trim();
        if (line) lines.push(line);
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

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as {
    pageId?: string;
    text?: string;
  };
  const page = body.pageId ? await asyncGetPage(body.pageId) : null;
  const text =
    body.text?.trim().slice(0, 6000) ||
    (page ? docText(await asyncGetDoc(page.id)).slice(0, 6000) : "");
  if (!text) {
    return NextResponse.json(
      { error: "页面内容为空，无法生成标签" },
      { status: 400 },
    );
  }
  try {
    const raw = await callAI(
      [
        {
          role: "system",
          content:
            "你是中文笔记标签助手。根据内容生成 3-5 个简短中文标签，每个不超过 8 个字，不要包含 #，不要解释。只输出 JSON 字符串数组，例如 [\"产品\",\"设计\"]。",
        },
        { role: "user", content: `内容：\n${text}\n\n标签：` },
      ],
      { maxTokens: 200, temperature: 0.2, accountId: account?.id,
    },
    );
    const cleaned = raw
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned) as unknown;
    const tags = Array.isArray(parsed)
      ? parsed
          .filter((item): item is string => typeof item === "string")
          .map((tag) => tag.replace(/^#/, "").trim().slice(0, 20))
          .filter(Boolean)
          .slice(0, 5)
      : [];
    return NextResponse.json({ tags });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
