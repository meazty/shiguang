import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import {
  asyncActivateLicense,
  asyncDeactivateLicense,
} from "@/lib/entitlement";
import { denyAdminAsync } from "@/lib/permissions";
import { hitRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (account.role !== "owner") {
    return NextResponse.json({ error: "仅管理员可访问" }, { status: 403 });
  }
  const limited = hitRateLimit(
    `entitlement:license:${account.id}`,
    10,
    60_000,
  );
  if (limited.limited) {
    return NextResponse.json(
      { error: "尝试过于频繁，请稍后再试" },
      {
        status: 429,
        headers: { "retry-after": String(limited.retryAfter) },
      },
    );
  }
  const body = (await request.json().catch(() => ({}))) as {
    token?: unknown;
  };
  if (typeof body.token !== "string") {
    return NextResponse.json({ error: "请粘贴许可证" }, { status: 400 });
  }
  const result = await asyncActivateLicense(body.token);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  await logAudit({
    action: "license.activate",
    target: result.status.license?.plan ?? "license",
    detail: result.status.license?.customer
      ? `${result.status.license.planLabel} · ${result.status.license.customer}`
      : (result.status.license?.planLabel ?? ""),
    actor: account.username,
  });
  return NextResponse.json({
    ...result.status,
    canManage: true,
  });
}

export async function DELETE(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const status = await asyncDeactivateLicense();
  const account = await accountForRequestAsync(request);
  await logAudit({
    action: "license.deactivate",
    target: "license",
    detail: "移除本地许可证",
    actor: account?.username,
  });
  return NextResponse.json({
    ...status,
    canManage: account?.role === "owner",
  });
}
