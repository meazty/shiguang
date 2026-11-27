import { NextResponse } from "next/server";
import {
  createWorkspaceAsync,
  getActiveWorkspaceIdAsync,
} from "@/lib/workspaces";
import { accountForRequestAsync } from "@/lib/accounts";
import { accessibleWorkspacesAsync } from "@/lib/isolation";
import { addMemberAsync } from "@/lib/members";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ workspaces: [], activeId: null });
  }
  const workspaces = await accessibleWorkspacesAsync(account);
  return NextResponse.json({
    workspaces,
    activeId:
      account.role === "owner"
        ? await getActiveWorkspaceIdAsync()
        : (workspaces[0]?.id ?? null),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    icon?: string | null;
    description?: string;
  };
  const account = await accountForRequestAsync(request);
  const workspace = await createWorkspaceAsync({
    name: body.name ?? "未命名空间",
    icon: body.icon ?? null,
    description: body.description ?? "",
  });
  if (account) {
    await addMemberAsync(workspace.id, {
      name: account.displayName || account.username,
      role: "manager",
      accountId: account.id,
    });
  }
  return NextResponse.json({ workspace }, { status: 201 });
}
