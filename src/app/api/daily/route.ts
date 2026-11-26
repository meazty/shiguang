import { NextResponse } from "next/server";
import { getOrCreateDaily } from "@/lib/pages";
import { todayKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { date?: string };
  const date =
    body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : todayKey();
  return NextResponse.json({ page: getOrCreateDaily(date) });
}
