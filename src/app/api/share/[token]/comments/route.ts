import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { asyncNotifyCommentAsync } from "@/lib/comment-notifications";
import { asyncAddComment } from "@/lib/comments-async";
import {
  asyncGetPage,
  asyncGetShareByToken,
  asyncPageIsWithin,
  asyncShareCookieValue,
} from "@/lib/pages-async";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { clientIp } from "@/lib/request-security";
import { hitRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

function shareCookieName(token: string): string {
  return `sg_share_${token}`;
}

async function access(request: Request, token: string) {
  const share = await asyncGetShareByToken(token);
  if (!share) return { error: "链接不存在", status: 404 } as const;
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return { error: "链接已过期", status: 410 } as const;
  }
  if (share.hasKey) {
    const cookie = request.headers
      .get("cookie")
      ?.match(
        new RegExp(`(?:^|;\\s*)${shareCookieName(token)}=([^;]+)`),
      )?.[1];
    if (cookie !== (await asyncShareCookieValue(token))) {
      return { error: "需要访问密钥", status: 401 } as const;
    }
  }
  return { share } as const;
}

async function targetPageId(sharePageId: string, requested: string | null) {
  if (!requested || requested === sharePageId) return sharePageId;
  const page = await asyncGetPage(requested);
  if (
    !page ||
    page.locked ||
    !(await asyncPageIsWithin(sharePageId, page.id))
  )
    return null;
  return page.id;
}

export async function GET(request: Request, { params }: Params) {
  const { token } = await params;
  const result = await access(request, token);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  const pageId = await targetPageId(
    result.share.pageId,
    new URL(request.url).searchParams.get("pageId"),
  );
  if (!pageId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const rows = await getAsyncDbAdapter().all(
    `SELECT c.id, c.body, c.block_id AS "blockId", c.anchor_text AS "anchorText",
            c.created_at AS "createdAt",
            COALESCE(NULLIF(a.display_name, ''), a.username) AS "authorName",
            a.username AS "authorUsername"
     FROM comments c
     LEFT JOIN accounts a ON a.id = c.author_id
     WHERE c.page_id = ?
     ORDER BY c.created_at ASC`,
    [pageId],
  );
  return NextResponse.json({ comments: rows });
}

export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const result = await access(request, token);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  if (result.share.permission !== "commenter") {
    return NextResponse.json({ error: "该分享不允许评论" }, { status: 403 });
  }
  const limit = hitRateLimit(
    `share-comment:${clientIp(request)}:${token}`,
    10,
    60_000,
  );
  if (limit.limited) {
    return NextResponse.json(
      { error: "评论过于频繁，请稍后再试" },
      { status: 429, headers: { "retry-after": String(limit.retryAfter) } },
    );
  }
  const pageId = await targetPageId(
    result.share.pageId,
    new URL(request.url).searchParams.get("pageId"),
  );
  if (!pageId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    body?: string;
    blockId?: string | null;
    anchorText?: string | null;
  };
  const text = body.body?.trim();
  if (!text) return NextResponse.json({ error: "内容为空" }, { status: 400 });
  const account = await accountForRequestAsync(request);
  const comment = await asyncAddComment({
    pageId,
    body: text.slice(0, 2000),
    blockId:
      typeof body.blockId === "string" ? body.blockId.slice(0, 120) : null,
    anchorText:
      typeof body.anchorText === "string"
        ? body.anchorText.trim().slice(0, 200) || null
        : null,
    author: account,
  });
  await asyncNotifyCommentAsync({
    pageId,
    commentId: comment.id,
    body: comment.body,
    author: account,
  }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
