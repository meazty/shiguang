import { NextResponse } from "next/server";
import { callAI } from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  try {
    const text = await callAI(
      [
        {
          role: "system",
          content: "你是 API 连通性测试助手，只回复 OK。",
        },
        { role: "user", content: "ping" },
      ],
      {
        maxTokens: 512,
        ignoreEnabled: true,
        allowEmpty: true,
        accountId: account?.id,
      },
    );
    return NextResponse.json({
      ok: true,
      text: text || "模型已响应（未返回正文）",
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
