import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  asyncGetDoc,
  asyncGetDocUpdatedAt,
  asyncGetPage,
} from "@/lib/pages-async";
import { asyncMergeDoc, asyncSaveDoc } from "@/lib/pages-async-save";
import { cleanupDatabasesForPage } from "@/lib/database-transfer";
import { hasPageUnlock, isPageLockedAsync } from "@/lib/page-lock";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

async function locked(pageId: string): Promise<boolean> {
  return await isPageLockedAsync(pageId) && !(await hasPageUnlock(pageId));
}

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  if (await locked(pageId)) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const updatedAt = await asyncGetDocUpdatedAt(pageId);
  if (new URL(request.url).searchParams.get("meta") === "1") {
    return NextResponse.json({ updatedAt });
  }
  const doc = await asyncGetDoc(pageId);
  return NextResponse.json({ doc, updatedAt });
}

export async function PUT(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  if (!(await asyncGetPage(pageId))) {
    return NextResponse.json({ error: "页面不存在" }, { status: 404 });
  }
  if (await locked(pageId)) {
    return NextResponse.json({ error: "页面已锁定" }, { status: 423 });
  }
  const body = (await request.json().catch(() => null)) as {
    doc?: unknown;
    baseUpdatedAt?: unknown;
    baseDoc?: unknown;
    merge?: unknown;
    force?: unknown;
  } | null;
  if (!body || body.doc === undefined) {
    return NextResponse.json({ error: "缺少 doc" }, { status: 400 });
  }
  const docJson = JSON.stringify(body.doc);
  if (docJson.length > 8_000_000) {
    return NextResponse.json({ error: "文档过大" }, { status: 413 });
  }
  const actor = (await accountForRequestAsync(request))?.username;
  const result = await asyncSaveDoc(pageId, docJson, {
    baseUpdatedAt:
      typeof body.baseUpdatedAt === "string" ? body.baseUpdatedAt : null,
    force: body.force === true,
    actor,
  });
  if (!result.ok) {
    if (Array.isArray(body.baseDoc) && body.merge !== false) {
      const merged = await asyncMergeDoc(
        pageId,
        {
          base: body.baseDoc,
          local: body.doc,
          expectedUpdatedAt: result.currentUpdatedAt,
        },
        actor,
      );
      if (merged.ok) {
        await cleanupDatabasesForPage(pageId, merged.doc);
        return NextResponse.json({
          ok: true,
          savedAt: merged.savedAt,
          merged: true,
          conflicts: merged.conflicts.length,
          doc: JSON.parse(merged.doc),
        });
      }
    }
    return NextResponse.json(
      {
        error: "文档已在其他位置被修改",
        conflict: true,
        currentUpdatedAt: result.currentUpdatedAt,
      },
      { status: 409 },
    );
  }
  await cleanupDatabasesForPage(pageId, docJson);
  return NextResponse.json({ ok: true, savedAt: result.savedAt });
}
