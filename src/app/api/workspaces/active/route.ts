import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { roleForWorkspaceAsync } from "@/lib/permissions";
import {
  getActiveWorkspaceIdAsync,
  setActiveWorkspaceAsync,
} from "@/lib/workspaces";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  return NextResponse.json({ workspaceId: await getActiveWorkspaceIdAsync() });
}

export async function PUT(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    workspaceId?: string;
  };
  if (!body.workspaceId) {
    return NextResponse.json({ error: "缺少 workspaceId" }, { status: 400 });
  }
  if (!(await roleForWorkspaceAsync(account, body.workspaceId))) {
    return NextResponse.json({ error: "无权切换到该空间" }, { status: 403 });
  }
  const workspace = await setActiveWorkspaceAsync(body.workspaceId);
  if (!workspace) {
    return NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, workspaceId: workspace.id });
}
