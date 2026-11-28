import { NextResponse } from "next/server";
import {
  createProperty,
  getDatabase,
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

type Params = { params: Promise<{ databaseId: string }> };

export async function POST(request: Request, { params }: Params) {
  const { databaseId } = await params;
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
    : "text";
  const property = await createProperty(databaseId, {
    name: body.name?.trim() || "新属性",
    type: type === "title" ? "text" : type,
    options: body.options,
  });
  return NextResponse.json({ property }, { status: 201 });
}
