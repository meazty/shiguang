import { NextResponse } from "next/server";
import { purgeAllArchived, purgePages } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id): id is string => typeof id === "string")
    : null;
  const purged = ids ? purgePages(ids) : purgeAllArchived();
  return NextResponse.json({ purged });
}
