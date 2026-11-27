import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { denyAdminAsync } from "@/lib/permissions";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? 30);
  return NextResponse.json({ events: await listAudit(limit) });
}
