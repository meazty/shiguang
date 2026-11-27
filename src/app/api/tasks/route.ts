import { NextResponse } from "next/server";
import { listTasksAsync } from "@/lib/tasks";
import { accountForRequestAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  const pages = account ? await visiblePagesAsync(account) : undefined;
  return NextResponse.json({ tasks: await listTasksAsync(pages) });
}
