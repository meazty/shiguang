import { NextResponse } from "next/server";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { accountForRequestAsync } from "@/lib/accounts";
import { roleForWorkspaceAsync } from "@/lib/permissions";
import {
  getActiveWorkspaceIdAsync,
  getWorkspaceAsync,
  listWorkspacesAsync,
  updateWorkspaceAsync,
} from "@/lib/workspaces";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ workspaceId: string }> };

async function deniedWorkspaceAdmin(
  request: Request,
  workspaceId: string,
): Promise<Response | null> {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const role = await roleForWorkspaceAsync(account, workspaceId);
  if (role === "owner" || role === "manager") return null;
  return role
    ? NextResponse.json({ error: "需要空间管理员权限" }, { status: 403 })
    : NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
}

export async function PATCH(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const denied = await deniedWorkspaceAdmin(request, workspaceId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    icon?: string | null;
    description?: string;
  };
  const workspace = await updateWorkspaceAsync(workspaceId, body);
  if (!workspace) {
    return NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
  }
  return NextResponse.json({ workspace });
}
export async function DELETE(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const denied = await deniedWorkspaceAdmin(request, workspaceId);
  if (denied) return denied;
  const workspace = await getWorkspaceAsync(workspaceId);
  if (!workspace) {
    return NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
  }
  const all = await listWorkspacesAsync();
  if (all.length <= 1) {
    return NextResponse.json(
      { error: "至少保留一个工作空间" },
      { status: 400 },
    );
  }
  if (all[0]?.id === workspaceId) {
    return NextResponse.json(
      { error: "默认工作空间不能删除" },
      { status: 400 },
    );
  }
  const url = new URL(request.url);
  if (url.searchParams.get("confirm") !== "delete") {
    return NextResponse.json(
      { error: "删除工作空间需要确认" },
      { status: 400 },
    );
  }
  if ((await getActiveWorkspaceIdAsync()) === workspaceId) {
    return NextResponse.json(
      { error: "不能删除当前工作空间，请先切换到其他空间" },
      { status: 400 },
    );
  }
  try {
    await getAsyncDbAdapter().transaction(async (db) => {
      await db.run("DELETE FROM pages WHERE workspace_id = ?", [workspaceId]);
      await db.run("DELETE FROM workspaces WHERE id = ?", [workspaceId]);
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "删除失败" },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true });
}
