import { NextResponse } from "next/server";
import { addInboxItem, listInbox } from "@/lib/inbox";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ items: listInbox() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    content?: string;
  };
  if (!body.content?.trim()) {
    return NextResponse.json({ error: "内容为空" }, { status: 400 });
  }
  return NextResponse.json(
    { item: addInboxItem(body.content) },
    { status: 201 },
  );
}
