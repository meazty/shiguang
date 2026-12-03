import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { denyPageReadAsync } from "@/lib/permissions";
import {
  leavePresence,
  listPresence,
  touchPresence,
  type PresenceCursor,
} from "@/lib/presence";

export const dynamic = "force-dynamic";

const MAX_OFFSET = 1_000_000;

function readCursor(value: unknown): PresenceCursor | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object") return null;
  const raw = value as { blockId?: unknown; offset?: unknown; end?: unknown };
  if (
    typeof raw.blockId !== "string" ||
    raw.blockId.length === 0 ||
    raw.blockId.length > 120
  ) {
    return null;
  }
  if (
    typeof raw.offset !== "number" ||
    !Number.isFinite(raw.offset) ||
    raw.offset < 0
  ) {
    return null;
  }
  const offset = Math.min(Math.floor(raw.offset), MAX_OFFSET);
  const end =
    typeof raw.end === "number" &&
    Number.isFinite(raw.end) &&
    raw.end > offset
      ? Math.min(Math.floor(raw.end), MAX_OFFSET)
      : undefined;
  return end === undefined
    ? { blockId: raw.blockId, offset }
    : { blockId: raw.blockId, offset, end };
}

type Params = { params: Promise<{ pageId: string }> };

export async function GET(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  const account = await accountForRequestAsync(request);
  return NextResponse.json({
    selfId: account?.id ?? null,
    viewers: listPresence(pageId),
  });
}

export async function POST(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    editing?: boolean;
    cursor?: unknown;
  };
  return NextResponse.json({
    selfId: account.id,
    viewers: touchPresence(
      pageId,
      account,
      Boolean(body.editing),
      Date.now(),
      readCursor(body.cursor),
    ),
  });
}

export async function DELETE(request: Request, { params }: Params) {
  const { pageId } = await params;
  const denied = await denyPageReadAsync(request, pageId);
  if (denied) return denied;
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  leavePresence(pageId, account.id);
  return NextResponse.json({ ok: true, viewers: listPresence(pageId) });
}
