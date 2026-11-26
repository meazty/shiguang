import { NextResponse } from "next/server";
import { listTasks } from "@/lib/tasks";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ tasks: listTasks() });
}
