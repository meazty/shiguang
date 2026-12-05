import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import {
  asyncReadSmtpConfig,
  asyncUpdateSmtpConfig,
  smtpPublicView,
  type SmtpPatch,
} from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  return NextResponse.json({ smtp: smtpPublicView(await asyncReadSmtpConfig()) });
}

export async function PUT(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as SmtpPatch;
  const patch: SmtpPatch = {
    ...(body.clear !== undefined ? { clear: Boolean(body.clear) } : {}),
    ...(body.host !== undefined ? { host: String(body.host) } : {}),
    ...(body.port !== undefined ? { port: body.port } : {}),
    ...(body.secure !== undefined ? { secure: Boolean(body.secure) } : {}),
    ...(body.user !== undefined ? { user: String(body.user) } : {}),
    ...(body.password !== undefined ? { password: String(body.password) } : {}),
    ...(body.clearPassword !== undefined
      ? { clearPassword: Boolean(body.clearPassword) }
      : {}),
    ...(body.from !== undefined ? { from: String(body.from) } : {}),
  };
  const result = await asyncUpdateSmtpConfig(patch);
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ smtp: result.view });
}
