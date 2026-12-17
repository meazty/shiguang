import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { denyEntitlementAsync } from "@/lib/entitlement";
import { runSync } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const locked = await denyEntitlementAsync("sync");
  if (locked) return locked;
  try {
    const report = await runSync();
    return NextResponse.json({ report });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
