import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { logAudit } from "@/lib/audit";
import { restoreBackup } from "@/lib/db";
import { denyAdminAsync } from "@/lib/permissions";
import { databaseProvider } from "@/lib/database-config";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  if (databaseProvider() === "postgres") {
    return NextResponse.json(
      { error: "PostgreSQL 模式请使用 JSON 恢复" },
      { status: 400 },
    );
  }
  const body = (await request.json().catch(() => ({}))) as { name?: string };
  if (!body.name) {
    return NextResponse.json({ error: "缺少备份文件名" }, { status: 400 });
  }

  const actor = (await accountForRequestAsync(request))?.username;
  const restored = restoreBackup(body.name);
  if (!restored) {
    return NextResponse.json({ error: "恢复失败" }, { status: 400 });
  }
  await logAudit({
    action: "backup.restore",
    detail: `${body.name}（审计已回滚至备份时刻）`,
    actor,
  });
  return NextResponse.json({ ok: true });
}
