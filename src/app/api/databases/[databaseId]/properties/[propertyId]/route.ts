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
  const property = database.properties.find((item) => item.id === propertyId);
  if (!property) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (property.type === "title" && type && type !== "title") {
    return NextResponse.json(
      { error: "标题列不能改成其他类型" },
      { status: 400 },
    );
  }
  if (
    type === "title" &&
    property.type !== "title" &&
    database.properties.some((item) => item.type === "title")
  ) {
    return NextResponse.json(
      { error: "已存在标题列" },
      { status: 400 },
    );
  }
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
