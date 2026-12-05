import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import {
  getAccountSettingAsync,
  setAccountSettingAsync,
} from "@/lib/account-settings";
import {
  asyncReadSmtpConfig,
  isReasonableEmail,
  smtpPublicView,
} from "@/lib/mail";

export const dynamic = "force-dynamic";

async function view(accountId: string) {
  const [email, pref, smtp] = await Promise.all([
    getAccountSettingAsync(accountId, "email"),
    getAccountSettingAsync(accountId, "email_notifications"),
    asyncReadSmtpConfig(),
  ]);
  return {
    email: email ?? "",
    emailNotifications: (pref ?? "1") !== "0",
    smtpConfigured: smtpPublicView(smtp).configured,
  };
}

export async function GET(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  return NextResponse.json(await view(account.id));
}

export async function PUT(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    email?: unknown;
    emailNotifications?: unknown;
  };
  if (body.email !== undefined) {
    if (typeof body.email !== "string") {
      return NextResponse.json({ error: "邮箱格式不正确" }, { status: 400 });
    }
    const email = body.email.trim();
    if (email && !isReasonableEmail(email)) {
      return NextResponse.json({ error: "邮箱格式不正确" }, { status: 400 });
    }
    await setAccountSettingAsync(account.id, "email", email);
  }
  if (body.emailNotifications !== undefined) {
    if (typeof body.emailNotifications !== "boolean") {
      return NextResponse.json({ error: "开关状态不正确" }, { status: 400 });
    }
    await setAccountSettingAsync(
      account.id,
      "email_notifications",
      body.emailNotifications ? "1" : "0",
    );
  }
  return NextResponse.json(await view(account.id));
}
