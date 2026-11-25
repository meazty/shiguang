import { NextResponse } from "next/server";
import { purgeAllArchived } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function DELETE() {
  const purged = purgeAllArchived();
  return NextResponse.json({ purged });
}
