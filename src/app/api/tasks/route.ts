import { NextResponse } from "next/server";
import { listTasksAsync } from "@/lib/tasks";
import { accountForRequest } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = accountForRequest(request);
  const pages = account ? await visiblePagesAsync(account) : undefined;
  return NextResponse.json({ tasks: await listTasksAsync(pages) });
}
