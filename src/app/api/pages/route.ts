import { NextResponse } from "next/server";
import { createPage, listArchivedPages, saveDoc } from "@/lib/pages";
import { asyncListPages } from "@/lib/pages-async";
import { accountForRequest } from "@/lib/accounts";
import { defaultWorkspaceFor, visiblePagesAsync } from "@/lib/isolation";
import { canEdit, roleForWorkspace } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const archived = url.searchParams.get("archived") === "1";
  const workspaceId = url.searchParams.get("workspaceId") ?? undefined;
  const account = accountForRequest(request);
  const pages = account
    ? await visiblePagesAsync(account)
    : await asyncListPages(workspaceId);
  return NextResponse.json({
    pages: archived
      ? pages.filter((page) => page.archivedAt)
      : pages.filter(
          (page) =>
            !page.archivedAt &&
            (!workspaceId || page.workspaceId === workspaceId),
        ),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    parentId?: string | null;
    icon?: string | null;
    workspaceId?: string | null;
    doc?: unknown;
  };
  const account = accountForRequest(request);
  const workspaceId =
    body.workspaceId ??
    (account ? defaultWorkspaceFor(account).id : undefined);
  const page = createPage({
    title: body.title ?? "",
    parentId: body.parentId ?? null,
    icon: body.icon ?? null,
    workspaceId,
  });
  if (Array.isArray(body.doc)) {
    saveDoc(page.id, JSON.stringify(body.doc));
  }
  return NextResponse.json({ page }, { status: 201 });
}
