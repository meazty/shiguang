import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  asyncGetPage,
  asyncGetShareByToken,
  asyncShareCookieValue,
  shareCookieName,
} from "@/lib/pages-async";
import {
  deleteDatabase,
  getDatabase,
  updateDatabase,
} from "@/lib/databases";
import { denyPageReadAsync, denyWriteAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ databaseId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { databaseId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const shareToken = new URL(request.url).searchParams.get("share");
  if (shareToken) {
    const share = await asyncGetShareByToken(shareToken);
    if (
      !share ||
      share.pageId !== database.pageId ||
      (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now())
    ) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    if (share.hasKey) {
      const store = await cookies();
      if (
        store.get(shareCookieName(shareToken))?.value !==
        (await asyncShareCookieValue(shareToken))
      ) {
        return NextResponse.json({ error: "需要访问密码" }, { status: 401 });
      }
    }
    const page = await asyncGetPage(database.pageId);
    if (!page || page.locked) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    return NextResponse.json({ database });
  }
  const denied = await denyPageReadAsync(request, database.pageId);
  if (denied) return denied;
  return NextResponse.json({ database });
}

export async function PATCH(request: Request, { params }: Params) {
  const { databaseId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as { title?: string };
  await updateDatabase(databaseId, {
    title: body.title !== undefined ? String(body.title) : undefined,
  });
  return NextResponse.json({ database: await getDatabase(databaseId) });
}

export async function DELETE(request: Request, { params }: Params) {
  const { databaseId } = await params;
  const database = await getDatabase(databaseId);
  if (!database) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const denied = await denyWriteAsync(request, database.pageId);
  if (denied) return denied;
  await deleteDatabase(databaseId);
  return NextResponse.json({ ok: true });
}
