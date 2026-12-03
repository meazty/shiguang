import { NextResponse } from "next/server";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { accountForRequestAsync } from "@/lib/accounts";
import { denyWriteAsync } from "@/lib/permissions";
import { visiblePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

type ShareRow = {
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
};

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const rows = await getAsyncDbAdapter().all<ShareRow>(
    `SELECT s.token, s.role, s.permission, s.expires_at AS "expiresAt",
            s.key_hash IS NOT NULL AS "hasKey", s.created_at AS "createdAt",
            p.id AS "pageId", p.title, p.icon, p.archived_at AS "archivedAt"
     FROM page_shares s
     JOIN pages p ON p.id = s.page_id
     ORDER BY s.created_at DESC`,
  );
  const visible = new Set(
    (await visiblePagesAsync(account, true)).map((page) => page.id),
  );
  return NextResponse.json({
    shares: account.role === "owner" ? rows : rows.filter((row) => visible.has(row.pageId)),
  });
}

export async function DELETE(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "缺少 token" }, { status: 400 });
  }
  const db = getAsyncDbAdapter();
  const share = await db.get<{ page_id?: string }>(
    "SELECT page_id FROM page_shares WHERE token = ?",
    [token],
  );
  if (!share?.page_id) {
    return NextResponse.json({ error: "分享不存在" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, share.page_id);
  if (denied) return denied;
  await db.run("DELETE FROM page_shares WHERE token = ?", [token]);
  return NextResponse.json({ ok: true });
}
