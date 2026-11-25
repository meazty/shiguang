import { NextResponse } from "next/server";
import { listAIModels } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    baseUrl?: string;
    apiKey?: string;
  };
  try {
    const models = await listAIModels({
      baseUrl: body.baseUrl,
      apiKey: body.apiKey,
    });
    return NextResponse.json({ models });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
