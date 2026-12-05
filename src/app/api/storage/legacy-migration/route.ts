import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import {
  migrateLegacyStorage,
  scanLegacyStorage,
} from "@/lib/storage-migration";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json(await scanLegacyStorage());
}

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json(await migrateLegacyStorage());
}
