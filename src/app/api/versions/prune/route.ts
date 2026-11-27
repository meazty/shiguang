import { NextResponse } from "next/server";
import { pruneVersions, versionStats } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(versionStats());
}

export async function POST() {
  const deleted = pruneVersions({ keepPerPage: 20, olderThanDays: 90 });
  return NextResponse.json({ ok: true, deleted, ...versionStats() });
}
