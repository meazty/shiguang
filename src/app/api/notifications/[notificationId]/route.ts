import { NextResponse } from "next/server";
import { markNotification, notificationOwned } from "@/lib/notifications";
import { accountForRequest } from "@/lib/accounts";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ notificationId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { notificationId } = await params;
  const account = accountForRequest(request);
  if (!notificationOwned(notificationId, account?.id)) {
    return NextResponse.json({ error: "通知不存在" }, { status: 404 });
  }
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

export async function DELETE(request: Request, { params }: Params) {
  const { notificationId } = await params;
  const account = accountForRequest(request);
  if (!notificationOwned(notificationId, account?.id)) {
    return NextResponse.json({ error: "通知不存在" }, { status: 404 });
  }
  markNotification(notificationId, "delete");
  return NextResponse.json({ ok: true });
}
