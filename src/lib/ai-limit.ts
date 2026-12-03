import { NextResponse } from "next/server";
import { hitRateLimit } from "@/lib/rate-limit";

const WINDOW_MS = 60_000;

/** Guards the configured AI provider (and its bill) from runaway loops. */
export function aiRateLimited(
  accountId: string,
  kind: string,
  limit: number,
): NextResponse | null {
  const result = hitRateLimit(`ai:${kind}:${accountId}`, limit, WINDOW_MS);
  if (!result.limited) return null;
  return NextResponse.json(
    { error: "请求过于频繁，请稍后再试" },
    { status: 429, headers: { "retry-after": String(result.retryAfter) } },
  );
}
