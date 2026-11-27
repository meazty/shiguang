import { NextResponse } from "next/server";
import { asyncDueNotifications } from "@/lib/notifications-async";
import { accountForRequestAsync } from "@/lib/accounts";
import { roleForPageAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  const items = [];
  for (const item of await asyncDueNotifications(account?.id)) {
    const allowed =
      account && account.role === "owner"
        ? true
        : item.pageId
          ? Boolean(account && (await roleForPageAsync(account, item.pageId)))
          : Boolean(account);
    if (allowed) items.push(item);
  }
  return NextResponse.json({ items });
}
