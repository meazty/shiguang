import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = getDb()
    .prepare(
      `SELECT s.token, s.role, s.permission, s.expires_at AS expiresAt,
              s.key_hash IS NOT NULL AS hasKey, s.created_at AS createdAt,
              p.id AS pageId, p.title, p.icon, p.archived_at AS archivedAt
       FROM page_shares s
       JOIN pages p ON p.id = s.page_id
       ORDER BY s.created_at DESC`,
    )
    .all() as Array<{
    token: string;
    role: string;
    permission: string;
    expiresAt: string | null;
    hasKey: number;
    createdAt: string;
    pageId: string;
    title: string;
    icon: string | null;
    archivedAt: string | null;
  }>;
  return NextResponse.json({ shares: rows });
}

export async function DELETE(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "缺少 token" }, { status: 400 });
  }
  getDb().prepare("DELETE FROM page_shares WHERE token = ?").run(token);
  return NextResponse.json({ ok: true });
}
