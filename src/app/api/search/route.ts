import { NextResponse } from "next/server";
import { searchPages } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  return NextResponse.json({ pages: searchPages(query) });
}
