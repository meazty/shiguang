import { NextResponse } from "next/server";
import { databaseProvider } from "@/lib/database-config";
import { hasOwnerAccount, needsSetup } from "@/lib/install-status";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    needsSetup: needsSetup(),
    hasOwner: hasOwnerAccount(),
    provider: databaseProvider(),
  });
}
