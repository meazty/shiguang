import { NextResponse } from "next/server";
import { markNotification } from "@/lib/notifications";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ notificationId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { notificationId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    action?: "read" | "unread" | "snooze";
    minutes?: number;
  };
  const action = body.action ?? "read";
  const notification = markNotification(
    notificationId,
    action,
    body.minutes ?? 10,
  );
  if (!notification) {
    return NextResponse.json({ error: "通知不存在" }, { status: 404 });
  }
  return NextResponse.json({ notification });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { notificationId } = await params;
  markNotification(notificationId, "delete");
  return NextResponse.json({ ok: true });
}
