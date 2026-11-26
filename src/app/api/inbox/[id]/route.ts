import { NextResponse } from "next/server";
import { removeInboxItem } from "@/lib/inbox";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  removeInboxItem(id);
  return NextResponse.json({ ok: true });
}
