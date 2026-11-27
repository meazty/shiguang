import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { checkDatabase, databaseStatus } from "@/lib/database-config";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({
    ...databaseStatus(),
    health: await checkDatabase(),
  });
}
