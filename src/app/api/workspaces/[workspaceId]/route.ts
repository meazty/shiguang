import { NextResponse } from "next/server";
import { updateWorkspace } from "@/lib/workspaces";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ workspaceId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { workspaceId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    icon?: string | null;
    description?: string;
  };
  const workspace = updateWorkspace(workspaceId, body);
  if (!workspace) {
    return NextResponse.json({ error: "工作空间不存在" }, { status: 404 });
  }
  return NextResponse.json({ workspace });
}
