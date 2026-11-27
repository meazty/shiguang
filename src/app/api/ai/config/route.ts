import { NextResponse } from "next/server";
import {
  clearAIConfigAsync,
  publicAIConfigAsync,
  saveAIConfigAsync,
} from "@/lib/ai";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  return NextResponse.json({
    config: await publicAIConfigAsync(account?.id),
  });
}

export async function PUT(request: Request) {
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as {
    enabled?: boolean;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  };
  await saveAIConfigAsync(
    {
      ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
      ...(body.baseUrl !== undefined
        ? { baseUrl: body.baseUrl.trim() || "https://api.openai.com/v1" }
        : {}),
      ...(body.model !== undefined
        ? { model: body.model.trim() || "gpt-4o-mini" }
        : {}),
      ...(body.apiKey ? { apiKey: body.apiKey.trim() } : {}),
    },
    account?.id,
  );
  return NextResponse.json({
    config: await publicAIConfigAsync(account?.id),
  });
}

export async function DELETE(request: Request) {
  const account = await accountForRequestAsync(request);
  await clearAIConfigAsync(account?.id);
  return NextResponse.json({
    config: await publicAIConfigAsync(account?.id),
  });
}
