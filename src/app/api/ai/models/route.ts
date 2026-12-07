import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { listAIModels } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    baseUrl?: string;
    apiKey?: string;
  };
  try {
    const models = await listAIModels({
      baseUrl: body.baseUrl,
      apiKey: body.apiKey,
      accountId: account.id,
    });
    return NextResponse.json({ models });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
