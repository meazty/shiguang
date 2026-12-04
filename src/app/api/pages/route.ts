import { NextResponse } from "next/server";
import { asyncCreatePage, asyncListPages } from "@/lib/pages-async";
import { asyncSaveDoc } from "@/lib/pages-async-save";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import { defaultWorkspaceForAsync, visiblePagesAsync } from "@/lib/isolation";
import { canEdit, roleForWorkspaceAsync } from "@/lib/permissions";
import { ensureManualPageAsync } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const archived = url.searchParams.get("archived") === "1";
  const workspaceId = url.searchParams.get("workspaceId") ?? undefined;
  const account = await accountForRequestAsync(request);
  if (account) await ensureManualPageAsync(account);
  const pages = account
    ? await visiblePagesAsync(account, archived)
    : await asyncListPages(workspaceId, archived);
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
  const account = await accountForRequestAsync(request);
  const workspaceId =
    body.workspaceId ??
    (account ? (await defaultWorkspaceForAsync(account)).id : undefined);
  if (!account || !canEdit(await roleForWorkspaceAsync(account, workspaceId ?? null))) {
    return NextResponse.json(
      { error: "当前账号没有写入权限" },
      { status: 403 },
    );
  }
  const page = await asyncCreatePage({
    title: body.title ?? "",
    parentId: body.parentId ?? null,
    icon: body.icon ?? null,
    workspaceId,
  });
  await logAudit({
    action: "page.create",
    target: page.id,
    detail: page.title.trim() || "未命名页面",
    actor: account.username,
  });
  if (Array.isArray(body.doc)) {
    await asyncSaveDoc(page.id, JSON.stringify(body.doc), {
      actor: account.username,
    });
  }
  return NextResponse.json({ page }, { status: 201 });
}
