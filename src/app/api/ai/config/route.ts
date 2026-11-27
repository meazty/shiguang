import { NextResponse } from "next/server";
import {
  clearAIConfig,
  publicAIConfig,
  saveAIConfig,
} from "@/lib/ai";
import { accountForRequest } from "@/lib/accounts";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ config: publicAIConfig() });
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    enabled?: boolean;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  };
  saveAIConfig({
    ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
    ...(body.baseUrl !== undefined
      ? { baseUrl: body.baseUrl.trim() || "https://api.openai.com/v1" }
      : {}),
    ...(body.model !== undefined
      ? { model: body.model.trim() || "gpt-4o-mini" }
      : {}),
    ...(body.apiKey ? { apiKey: body.apiKey.trim() } : {}),
  });
  return NextResponse.json({ config: publicAIConfig() });
}

export async function DELETE() {
  clearAIConfig();
  return NextResponse.json({ config: publicAIConfig() });
}
