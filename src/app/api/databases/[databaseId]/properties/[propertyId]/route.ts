import { NextResponse } from "next/server";
import {
  deleteProperty,
  getDatabase,
  updateProperty,
  type DatabasePropertyType,
} from "@/lib/databases";
import { denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const TYPES = new Set<DatabasePropertyType>([
  "title",
  "text",
  "number",
  "select",
  "multi_select",
  "date",
  "checkbox",
  "url",
]);

type Params = {
  params: Promise<{ databaseId: string; propertyId: string }>;
};

export async function PATCH(request: Request, { params }: Params) {
  const { databaseId, propertyId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    type?: string;
    options?: Record<string, unknown>;
  };
  const type = TYPES.has(body.type as DatabasePropertyType)
    ? (body.type as DatabasePropertyType)
    : undefined;
  await updateProperty(databaseId, propertyId, {
    name: body.name !== undefined ? String(body.name) : undefined,
    type,
    options: body.options,
  });
  return NextResponse.json({ database: await getDatabase(databaseId) });
}

export async function DELETE(request: Request, { params }: Params) {
  const { databaseId, propertyId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  await deleteProperty(databaseId, propertyId);
  return NextResponse.json({ database: await getDatabase(databaseId) });
}
