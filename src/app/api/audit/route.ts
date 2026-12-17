import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { clearAudit, isAuditGroup, listAudit } from "@/lib/audit";
import { denyAdminAsync } from "@/lib/permissions";
import { denyEntitlementAsync } from "@/lib/entitlement";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const locked = await denyEntitlementAsync("audit");
  if (locked) return locked;
  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get("limit") ?? 30);
  const rawOffset = Number(url.searchParams.get("offset") ?? 0);
  const rawGroup = url.searchParams.get("group");
  const page = await listAudit({
    limit: Number.isFinite(rawLimit) ? rawLimit : 30,
    offset: Number.isFinite(rawOffset) ? rawOffset : 0,
    group: isAuditGroup(rawGroup) ? rawGroup : "all",
  });
  return NextResponse.json(page);
}

export async function DELETE(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const locked = await denyEntitlementAsync("audit");
  if (locked) return locked;
  const actor = (await accountForRequestAsync(request))?.username;
  const result = await clearAudit(actor);
  return NextResponse.json({ ok: true, ...result });
}
