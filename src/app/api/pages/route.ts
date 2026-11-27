import { NextResponse } from "next/server";
import { createPage, listArchivedPages, listPages, saveDoc } from "@/lib/pages";
import { getDefaultWorkspace } from "@/lib/workspaces";
import { denyWrite } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const archived = url.searchParams.get("archived") === "1";
  const workspaceId = url.searchParams.get("workspaceId") ?? undefined;
  return NextResponse.json({
    pages: archived ? listArchivedPages() : listPages(workspaceId),
  });
}

export async function POST(request: Request) {
  const denied = denyWrite(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    parentId?: string | null;
    icon?: string | null;
    workspaceId?: string | null;
    doc?: unknown;
  };
  const page = createPage({
    title: body.title ?? "",
    parentId: body.parentId ?? null,
    icon: body.icon ?? null,
    workspaceId: body.workspaceId ?? getDefaultWorkspace().id,
  });
  if (Array.isArray(body.doc)) {
    saveDoc(page.id, JSON.stringify(body.doc));
  }
  return NextResponse.json({ page }, { status: 201 });
}
