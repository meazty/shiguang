import { NextResponse } from "next/server";
import {
  asyncArchivePageTree,
  asyncGetPage,
  asyncIsDescendantOf,
  asyncPurgePage,
  asyncUpdatePage,
} from "@/lib/pages-async";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Action = "archive" | "delete" | "tag" | "move";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    ids?: unknown;
    action?: Action;
    tag?: unknown;
    parentId?: unknown;
  };
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id): id is string => typeof id === "string").slice(0, 200)
    : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "没有选择页面" }, { status: 400 });
  }
  const action = body.action;
  for (const id of ids) {
    const denied = await denyWriteAsync(request, id);
    if (denied) return denied;
  }

  if (action === "archive") {
    let count = 0;
    for (const id of new Set(ids)) count += await asyncArchivePageTree(id);
    return NextResponse.json({ ok: true, count });
  }

  if (action === "delete") {
    for (const id of new Set(ids)) await asyncPurgePage(id);
    return NextResponse.json({ ok: true, count: ids.length });
  }

  if (action === "tag") {
    const tag = typeof body.tag === "string" ? body.tag.trim() : "";
    if (!tag) {
      return NextResponse.json({ error: "标签名为空" }, { status: 400 });
    }
    let count = 0;
    for (const id of new Set(ids)) {
      const page = await asyncGetPage(id);
      if (!page) continue;
      const tags = page.tags.includes(tag)
        ? page.tags
        : [...page.tags, tag].slice(0, 12);
      await asyncUpdatePage(id, { tags });
      count += 1;
    }
    return NextResponse.json({ ok: true, count });
  }

  if (action === "move") {
    const parentId =
      typeof body.parentId === "string" && body.parentId ? body.parentId : null;
    const parent = parentId ? await asyncGetPage(parentId) : null;
    if (parentId && !parent) {
      return NextResponse.json({ error: "目标页面不存在" }, { status: 404 });
    }
    if (parentId) {
      const targetDenied = await denyWriteAsync(request, parentId);
      if (targetDenied) {
        return NextResponse.json({ error: "目标页面不存在" }, { status: 404 });
      }
    }
    let count = 0;
    for (const id of new Set(ids)) {
      if (id === parentId) continue;
      if (parentId && (await asyncIsDescendantOf(id, parentId))) continue;
      if (parentId) {
        const source = await asyncGetPage(id);
        if (!source || source.workspaceId !== parent?.workspaceId) continue;
      }
      const page = await asyncUpdatePage(id, { parentId });
      if (page) count += 1;
    }
    return NextResponse.json({ ok: true, count });
  }

  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
