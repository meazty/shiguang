import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDatabase } from "@/lib/databases";
import { getShareByToken, shareCookieName, shareCookieValue } from "@/lib/pages";
import { asyncGetPage } from "@/lib/pages-async";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ token: string; databaseId: string }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { token, databaseId } = await params;
  const share = getShareByToken(token);
  if (
    !share ||
    (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now())
  ) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (share.hasKey) {
    const store = await cookies();
    if (
      store.get(shareCookieName(token))?.value !== shareCookieValue(token)
    ) {
      return NextResponse.json({ error: "需要访问密码" }, { status: 401 });
    }
  }
  const database = await getDatabase(databaseId);
  if (!database || database.pageId !== share.pageId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const page = await asyncGetPage(database.pageId);
  if (!page || page.locked) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ database });
}
