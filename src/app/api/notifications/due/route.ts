import { NextResponse } from "next/server";
import { asyncDueNotifications } from "@/lib/notifications-async";
import { accountForRequest } from "@/lib/accounts";
import { roleForPage } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = accountForRequest(request);
  const items = (await asyncDueNotifications(account?.id)).filter((item) =>
    account && account.role === "owner"
      ? true
      : item.pageId
        ? Boolean(account && roleForPage(account, item.pageId))
        : Boolean(account),
  );
  return NextResponse.json({ items });
}
