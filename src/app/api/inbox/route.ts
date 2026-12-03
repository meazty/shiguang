import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { addInboxItemAsync, listInboxAsync } from "@/lib/inbox";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  return NextResponse.json({ items: await listInboxAsync(account.id) });
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    content?: string;
  };
  if (!body.content?.trim()) {
    return NextResponse.json({ error: "内容为空" }, { status: 400 });
  }
  return NextResponse.json(
    { item: await addInboxItemAsync(body.content, account.id) },
    { status: 201 },
  );
}
