import { NextResponse } from "next/server";
import { deleteCustomTemplate } from "@/lib/page-templates";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  deleteCustomTemplate(id);
  return NextResponse.json({ ok: true });
}
