import { NextResponse } from "next/server";
import {
  asyncArchivePage,
  asyncGetPage,
  asyncIsDescendantOf,
  asyncPurgePage,
  asyncUpdatePage,
} from "@/lib/pages-async";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { pageId } = await params;
  const page = await asyncGetPage(pageId);
  if (!page) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ page });
}

export async function PATCH(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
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
  if (body.parentId && (await asyncIsDescendantOf(pageId, body.parentId))) {
    return NextResponse.json({ error: "不能移动到子页面" }, { status: 400 });
  }
  if (body.archived === true) await asyncArchivePage(pageId, true);
  if (body.archived === false) await asyncArchivePage(pageId, false);
  const page = await asyncUpdatePage(pageId, body);
  if (!page) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ page });
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyWriteAsync(request, pageId);
  if (denied) return denied;
  await asyncPurgePage(pageId);
  return NextResponse.json({ ok: true });
}
