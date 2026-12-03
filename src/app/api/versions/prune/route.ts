import { NextResponse } from "next/server";
import { asyncPruneVersions, asyncVersionStats } from "@/lib/pages-async";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json(await asyncVersionStats());
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const deleted = await asyncPruneVersions({
    keepPerPage: 20,
    olderThanDays: 90,
  });
  return NextResponse.json({
    ok: true,
    deleted,
    ...(await asyncVersionStats()),
  });
}
