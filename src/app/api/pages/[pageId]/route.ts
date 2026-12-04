import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import {
  asyncArchivePage,
  asyncGetPage,
  asyncIsDescendantOf,
  asyncPurgePage,
  asyncUpdatePage,
} from "@/lib/pages-async";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  const page = await asyncGetPage(pageId);
  if (!page) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ page });
}

export async function PATCH(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const before = await asyncGetPage(pageId);
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    icon?: string | null;
    cover?: string | null;
    coverY?: number;
    parentId?: string | null;
    pinned?: boolean;
    tags?: string[];
    archived?: boolean;
  };
  if (body.parentId === pageId) {
    return NextResponse.json({ error: "不能移动到自身" }, { status: 400 });
  }
  if (body.parentId) {
    const source = await asyncGetPage(pageId);
    const target = await asyncGetPage(body.parentId);
    if (!source || !target) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    if (source.workspaceId !== target.workspaceId) {
      return NextResponse.json({ error: "不能跨工作空间移动页面" }, { status: 400 });
    }
    const targetDenied = await denyWriteAsync(request, body.parentId);
    if (targetDenied) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
  }
  if (body.parentId && (await asyncIsDescendantOf(pageId, body.parentId))) {
    return NextResponse.json({ error: "不能移动到子页面" }, { status: 400 });
  }
  if (body.archived === true) await asyncArchivePage(pageId, true);
  if (body.archived === false) await asyncArchivePage(pageId, false);
  const page = await asyncUpdatePage(pageId, body);
  if (!page) return NextResponse.json({ error: "not found" }, { status: 404 });
  const actor = (await accountForRequestAsync(request))?.username;
  const title = page.title.trim() || "未命名页面";
  if (body.archived === true && !before?.archivedAt) {
    await logAudit({
      action: "page.archive",
      target: pageId,
      detail: title,
      actor,
    });
  } else if (body.archived === false && before?.archivedAt) {
    await logAudit({
      action: "page.restore",
      target: pageId,
      detail: title,
      actor,
    });
  } else if (before && body.title !== undefined && before.title !== page.title) {
    await logAudit({
      action: "page.rename",
      target: pageId,
      detail: `${before.title.trim() || "未命名页面"} → ${title}`,
      actor,
    });
  }
  return NextResponse.json({ page });
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  const before = await asyncGetPage(pageId);
  await asyncPurgePage(pageId);
  if (before) {
    await logAudit({
      action: "page.delete",
      target: pageId,
      detail: before.title.trim() || "未命名页面",
      actor: (await accountForRequestAsync(request))?.username,
    });
  }
  return NextResponse.json({ ok: true });
}
