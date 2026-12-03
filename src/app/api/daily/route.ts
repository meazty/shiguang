import { NextResponse } from "next/server";
import { asyncGetOrCreateDaily } from "@/lib/pages-async";
import { accountForRequestAsync } from "@/lib/accounts";
import { activeWorkspaceForAsync } from "@/lib/isolation";
import { getActiveWorkspaceIdAsync } from "@/lib/workspaces";
import { todayKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { date?: string };
  const date =
    body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : todayKey();
  const account = await accountForRequestAsync(request);
  const workspaceId = account
    ? await activeWorkspaceForAsync(account)
    : await getActiveWorkspaceIdAsync();
  return NextResponse.json({ page: await asyncGetOrCreateDaily(date, workspaceId) });
}
