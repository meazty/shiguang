import { NextResponse } from "next/server";
import { accountForRequestAsync } from "@/lib/accounts";
import { getAccountSettingAsync } from "@/lib/account-settings";
import {
  asyncReadSmtpConfig,
  asyncSendMail,
  isReasonableEmail,
  smtpPublicView,
} from "@/lib/mail";
import { denyAdminAsync } from "@/lib/permissions";
import { hitRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const account = await accountForRequestAsync(request);
  if (!account) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const limited = hitRateLimit(`smtp-test:${account.id}`, 5, 60_000);
  if (limited.limited) {
    return NextResponse.json(
      { error: "操作太频繁，请稍后再试" },
      { status: 429, headers: { "retry-after": String(limited.retryAfter) } },
    );
  }

  if (!smtpPublicView(await asyncReadSmtpConfig()).configured) {
    return NextResponse.json({ error: "请先保存 SMTP 配置" }, { status: 400 });
  }
  const email = (await getAccountSettingAsync(account.id, "email"))?.trim() ?? "";
  if (!isReasonableEmail(email)) {
    return NextResponse.json(
      { error: "请先在「邮件摘要」中填写接收邮箱" },
      { status: 400 },
    );
  }

  const result = await asyncSendMail({
    to: email,
    subject: "[拾光] 邮件服务测试",
    text: [
      "这是一封来自拾光的测试邮件。",
      "",
      "收到它说明 SMTP 配置可用，提及与新回复会按账号开关发送摘要。",
      "",
      "—— 拾光",
    ].join("\n"),
  });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "发送失败" },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true });
}
