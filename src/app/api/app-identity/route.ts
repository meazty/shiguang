import { NextResponse } from "next/server";
import { asyncReadAppIdentity, asyncWriteAppIdentity } from "@/lib/app-identity";
import { accountForRequestAsync } from "@/lib/accounts";
import { denyAdminAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  return NextResponse.json({
    identity: await asyncReadAppIdentity(account?.id),
  });
}

export async function PUT(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    logo?: string | null;
    description?: string;
  };
  const identity = await asyncWriteAppIdentity({
    ...(body.name !== undefined ? { name: body.name.trim() || "拾光" } : {}),
    ...(body.logo !== undefined ? { logo: body.logo } : {}),
    ...(body.description !== undefined ? { description: body.description } : {}),
  });
  return NextResponse.json({ identity });
}
