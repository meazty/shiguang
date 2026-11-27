import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { denyAdmin } from "@/lib/permissions";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? 30);
  return NextResponse.json({ events: listAudit(limit) });
}
