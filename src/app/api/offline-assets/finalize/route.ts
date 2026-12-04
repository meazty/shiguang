import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { databaseProvider, postgresRuntimeEnabled } from "@/lib/database-config";
import { canEdit, roleForPageAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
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

  const db = getAsyncDbAdapter();
  const finder =
    postgresRuntimeEnabled() && databaseProvider() === "postgres"
      ? "strpos"
      : "instr";

  const affected = new Set<string>();
  for (const table of ["page_docs", "page_versions"]) {
    const rows = await db.all<{ pageId: string }>(
      `SELECT DISTINCT page_id AS pageId FROM ${table} WHERE ${finder}(doc, ?) > 0`,
      [from],
    );
    for (const row of rows) affected.add(row.pageId);
  }
  const editable: string[] = [];
  for (const pageId of affected) {
    if (canEdit(await roleForPageAsync(account, pageId))) editable.push(pageId);
  }

  let count = 0;
  if (editable.length > 0) {
    const placeholders = editable.map(() => "?").join(",");
    for (const table of ["page_docs", "page_versions"]) {
      const result = await db.run(
        `UPDATE ${table} SET doc = replace(doc, ?, ?) WHERE ${finder}(doc, ?) > 0 AND page_id IN (${placeholders})`,
        [from, to, from, ...editable],
      );
      count += result.changes;
    }
  }
  if (account.role === "owner") {
    const result = await db.run(
      `UPDATE page_templates SET doc = replace(doc, ?, ?) WHERE ${finder}(doc, ?) > 0`,
      [from, to, from],
    );
    count += result.changes;
  }
  return NextResponse.json({ ok: true, count });
}
