import { getAsyncDbAdapter } from "@/lib/db/client";
import { asyncSendMail, isReasonableEmail } from "@/lib/mail";

export type CommentEmailKind = "mention" | "reply";

const clean = (value: string): string =>
  value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();

export function previewText(body: string): string {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

export function buildCommentEmail(input: {
  kind: CommentEmailKind;
  pageTitle: string;
  actorName: string;
  preview: string;
  pageId?: string;
}): { subject: string; text: string } {
  const title = clean(input.pageTitle) || "未命名页面";
  const actor = clean(input.actorName) || "有人";
  const kindLabel = input.kind === "mention" ? "提到你" : "新回复";
  const subject = `[拾光] ${kindLabel}：${title}`;
  const lines = [
    input.kind === "mention"
      ? `${actor} 在评论中提到了你。`
      : `${actor} 回复了页面评论。`,
    "",
    `页面：${title}`,
    `内容：${clean(input.preview) || "（无正文）"}`,
  ];
  const base = process.env.SHIGUANG_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (base && input.pageId) {
    lines.push("", `查看：${base}/p/${input.pageId}`);
  }
  lines.push("", "—— 拾光邮件通知，可在 设置 → 通知 中关闭");
  return { subject, text: lines.join("\n") };
}

/**
 * Best-effort delivery: failures never surface to the comment request.
 * Only accounts with an email, enabled preference and a live session-free
 * record receive mail; disabled/deleted accounts are skipped.
 */
export async function asyncDeliverCommentEmails(input: {
  pageId: string;
  pageTitle: string;
  preview: string;
  actorId: string | null;
  actorName: string;
  recipients: Map<string, CommentEmailKind>;
}): Promise<number> {
  const targets = [...input.recipients.entries()].filter(
    ([accountId]) => accountId !== input.actorId,
  );
  if (targets.length === 0) return 0;

  try {
    const db = getAsyncDbAdapter();
    const ids = targets.map(([accountId]) => accountId);
    const rows = await db.all<{ id: string; email: string }>(
      `SELECT a.id AS id, s.value AS email
         FROM accounts a
         JOIN account_settings s ON s.account_id = a.id AND s.key = 'email'
         LEFT JOIN account_settings n
           ON n.account_id = a.id AND n.key = 'email_notifications'
        WHERE a.id IN (${ids.map(() => "?").join(",")})
          AND a.disabled_at IS NULL
          AND a.deletion_requested_at IS NULL
          AND COALESCE(n.value, '1') <> '0'`,
      ids,
    );
    const emails = new Map(
      rows.map((row) => [String(row.id), String(row.email ?? "").trim()]),
    );
    let sent = 0;
    for (const [accountId, kind] of targets) {
      const to = emails.get(accountId) ?? "";
      if (!isReasonableEmail(to)) continue;
      const { subject, text } = buildCommentEmail({
        kind,
        pageTitle: input.pageTitle,
        actorName: input.actorName,
        preview: input.preview,
        pageId: input.pageId,
      });
      const result = await asyncSendMail({ to, subject, text });
      if (result.ok) sent += 1;
    }
    return sent;
  } catch (error) {
    console.warn(
      "[mail] comment email delivery failed",
      (error as Error).message.slice(0, 120),
    );
    return 0;
  }
}
