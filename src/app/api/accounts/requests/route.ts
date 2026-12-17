import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  listRegistrationsAsync,
  reviewRegistrationAsync,
} from "@/lib/registrations";
import { denyNewSeatAsync } from "@/lib/entitlement";

export const dynamic = "force-dynamic";

async function adminAccount(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account || account.role !== "owner") return null;
  return account;
}

export async function GET(request: Request) {
  if (!(await adminAccount(request))) {
    return NextResponse.json({ error: "仅管理员可查看" }, { status: 403 });
  }
  return NextResponse.json({ requests: await listRegistrationsAsync() });
}

export async function POST(request: Request) {
  const account = await adminAccount(request);
  if (!account) {
    return NextResponse.json({ error: "仅管理员可操作" }, { status: 403 });
  }
  try {
    const body = (await request.json()) as {
      id?: string;
      action?: "approve" | "reject";
    };
    if (!body.id || (body.action !== "approve" && body.action !== "reject")) {
      return NextResponse.json({ error: "参数不完整" }, { status: 400 });
    }
    if (body.action === "approve") {
      const seatDenied = await denyNewSeatAsync();
      if (seatDenied) return seatDenied;
    }
    const result = await reviewRegistrationAsync({
      id: body.id,
      action: body.action,
      reviewerId: account.id,
    });
    return NextResponse.json({ ok: true, request: result });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "处理失败" },
      { status: 400 },
    );
  }
}
