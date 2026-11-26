import { NextResponse } from "next/server";
import { syncStatus } from "@/lib/sync";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await syncStatus());
}
