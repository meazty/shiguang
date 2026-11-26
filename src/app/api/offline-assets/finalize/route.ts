import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    from?: unknown;
    to?: unknown;
  };
  const from = typeof body.from === "string" ? body.from : "";
  const to = typeof body.to === "string" ? body.to : "";
  if (
    !(from.startsWith("data:") || from.startsWith("offline-asset://")) ||
    from.length > 8_000_000 ||
    !to.startsWith("/api/files/")
  ) {
    return NextResponse.json({ error: "参数不合法" }, { status: 400 });
  }

  const db = getDb();
  const statements = [
    "UPDATE page_docs SET doc = replace(doc, ?, ?) WHERE instr(doc, ?) > 0",
    "UPDATE page_versions SET doc = replace(doc, ?, ?) WHERE instr(doc, ?) > 0",
    "UPDATE page_templates SET doc = replace(doc, ?, ?) WHERE instr(doc, ?) > 0",
  ];
  let count = 0;
  for (const sql of statements) {
    const result = db.prepare(sql).run(from, to, from);
    count += Number(result.changes ?? 0);
  }
  return NextResponse.json({ ok: true, count });
}
