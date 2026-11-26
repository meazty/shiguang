import { NextResponse } from "next/server";
import {
  createCustomTemplate,
  listCustomTemplates,
} from "@/lib/page-templates";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ templates: listCustomTemplates() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    description?: string;
    icon?: string | null;
    title?: string;
    doc?: unknown;
  };
  if (!body.name?.trim() || typeof body.doc !== "string") {
    return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  }
  try {
    const template = createCustomTemplate({
      name: body.name,
      description: body.description,
      icon: body.icon,
      title: body.title,
      doc: body.doc,
    });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
}
