import { NextResponse } from "next/server";
import { asyncReadAppIdentity, writeAppIdentity } from "@/lib/app-identity";
import { accountForRequestAsync } from "@/lib/accounts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  return NextResponse.json({
    identity: await asyncReadAppIdentity(account?.id),
  });
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    logo?: string | null;
    description?: string;
  };
  const identity = writeAppIdentity({
    ...(body.name !== undefined ? { name: body.name.trim() || "拾光" } : {}),
    ...(body.logo !== undefined ? { logo: body.logo } : {}),
    ...(body.description !== undefined ? { description: body.description } : {}),
  });
  return NextResponse.json({ identity });
}
