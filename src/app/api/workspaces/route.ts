import { NextResponse } from "next/server";
import {
  createWorkspace,
  getActiveWorkspaceId,
  listWorkspaces,
} from "@/lib/workspaces";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    workspaces: listWorkspaces(),
    activeId: getActiveWorkspaceId(),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    icon?: string | null;
    description?: string;
  };
  const workspace = createWorkspace({
    name: body.name ?? "未命名空间",
    icon: body.icon ?? null,
    description: body.description ?? "",
  });
  return NextResponse.json({ workspace }, { status: 201 });
}
