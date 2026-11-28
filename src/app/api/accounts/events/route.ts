import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { listAuthEventsAsync } from "@/lib/auth-events";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({ events: await listAuthEventsAsync(40) });
}
