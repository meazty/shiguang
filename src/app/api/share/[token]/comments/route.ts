import { NextResponse } from "next/server";
import {
  getShareByToken,
  shareCookieName,
  shareCookieValue,
} from "@/lib/pages";
import { getDb, newId, nowIso } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

function access(request: Request, token: string) {
  const share = getShareByToken(token);
  if (!share) return { error: "链接不存在", status: 404 } as const;
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return { error: "链接已过期", status: 410 } as const;
  }
  if (share.hasKey) {
    const cookie = request.headers
      .get("cookie")
      ?.match(new RegExp(`(?:^|;\\s*)${shareCookieName(token)}=([^;]+)`))?.[1];
    if (cookie !== shareCookieValue(token)) {
      return { error: "需要访问密钥", status: 401 } as const;
    }
  }
  return { share } as const;
}

export async function GET(request: Request, { params }: Params) {
  const { token } = await params;
  const result = access(request, token);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  const rows = getDb()
    .prepare(
      "SELECT id, body, created_at AS createdAt FROM comments WHERE page_id = ? ORDER BY created_at ASC",
    )
    .all(result.share.pageId);
  return NextResponse.json({ comments: rows });
}

export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const result = access(request, token);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  if (result.share.permission !== "commenter") {
    return NextResponse.json({ error: "该分享不允许评论" }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as { body?: string };
  const text = body.body?.trim();
  if (!text) return NextResponse.json({ error: "内容为空" }, { status: 400 });
  getDb()
    .prepare(
      "INSERT INTO comments (id, page_id, block_id, anchor_text, body, created_at) VALUES (?, ?, NULL, NULL, ?, ?)",
    )
    .run(newId(), result.share.pageId, text.slice(0, 2000), nowIso());
  return NextResponse.json({ ok: true });
}
