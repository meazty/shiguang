import { NextResponse } from "next/server";
import { dueNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ items: dueNotifications() });
}
