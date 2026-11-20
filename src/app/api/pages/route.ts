import { NextResponse } from "next/server";
import { createPage, listArchivedPages, listPages } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const archived = new URL(request.url).searchParams.get("archived") === "1";
  return NextResponse.json({
    pages: archived ? listArchivedPages() : listPages(),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    parentId?: string | null;
    icon?: string | null;
  };
  const page = createPage({
    title: body.title ?? "",
    parentId: body.parentId ?? null,
    icon: body.icon ?? null,
  });
  return NextResponse.json({ page }, { status: 201 });
}
