import { NextResponse } from "next/server";
import { dueNotifications } from "@/lib/notifications";
import { accountForRequest } from "@/lib/accounts";
import { roleForPage } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ items: dueNotifications() });
}
