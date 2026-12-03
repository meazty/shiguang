import { NextResponse } from "next/server";
import { databaseProvider } from "@/lib/database-config";
import { hasOwnerAccountAsync, needsSetupAsync } from "@/lib/install-status";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    needsSetup: await needsSetupAsync(),
    hasOwner: await hasOwnerAccountAsync(),
    provider: databaseProvider(),
  });
}
