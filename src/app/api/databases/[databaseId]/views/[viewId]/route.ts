import { NextResponse } from "next/server";
import { getDatabase, updateView } from "@/lib/databases";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ databaseId: string; viewId: string }>;
};

export async function PATCH(request: Request, { params }: Params) {
  const { databaseId, viewId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    config?: Record<string, unknown>;
  };
  await updateView(databaseId, viewId, {
    name: body.name !== undefined ? String(body.name) : undefined,
    config: body.config,
  });
  return NextResponse.json({ ok: true });
}
