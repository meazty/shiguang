import { NextResponse } from "next/server";
import { asyncMarkNotification } from "@/lib/notifications-async";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ notificationId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { notificationId } = await params;
  const account = await accountForRequestAsync(request);
  const body = (await request.json().catch(() => ({}))) as {
    action?: "read" | "unread" | "snooze";
    minutes?: number;
  };
  const action = body.action ?? "read";
  const notification = await asyncMarkNotification(
    notificationId,
    action,
    body.minutes ?? 10,
    account?.id,
  );
  if (!notification) {
    return NextResponse.json({ error: "通知不存在" }, { status: 404 });
  }
  return NextResponse.json({ notification });
}

export async function DELETE(request: Request, { params }: Params) {
  const { notificationId } = await params;
  const account = await accountForRequestAsync(request);
  await asyncMarkNotification(
    notificationId,
    "delete",
    10,
    account?.id,
  );
  return NextResponse.json({ ok: true });
}
