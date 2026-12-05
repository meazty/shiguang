import { getAsyncDbAdapter } from "@/lib/db/client";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import nodemailer from "nodemailer";

const META_KEY = "smtp";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
};

export type SmtpPublicView = {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  from: string;
  passwordSet: boolean;
};

export type SmtpPatch = Partial<Omit<SmtpConfig, "port">> & {
  port?: number | string;
  clear?: boolean;
  clearPassword?: boolean;
};

export type MailResult = {
  ok: boolean;
  skipped?: boolean;
  error?: string;
};

const DEFAULT_CONFIG: SmtpConfig = {
  host: "",
  port: 587,
  secure: false,
  user: "",
  password: "",
  from: "",
};

export function isReasonableEmail(value: string): boolean {
  const email = value.trim();
  if (!email || email.length > 254) return false;
  if (/[\r\n]/.test(email)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function decodeConfig(raw: Partial<SmtpConfig>): SmtpConfig {
  return {
    host: String(raw.host ?? ""),
    port: Number(raw.port) || DEFAULT_CONFIG.port,
    secure: Boolean(raw.secure),
    user: String(raw.user ?? ""),
    password: decryptSecret(String(raw.password ?? "")),
    from: String(raw.from ?? ""),
  };
}

function encodeConfig(config: SmtpConfig): SmtpConfig {
  return {
    ...config,
    password: config.password ? encryptSecret(config.password) : "",
  };
}

export async function asyncReadSmtpConfig(): Promise<SmtpConfig> {
  try {
    const row = await getAsyncDbAdapter().get<{ value?: string }>(
      "SELECT value FROM meta WHERE key = ?",
      [META_KEY],
    );
    if (!row?.value) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(row.value) as Partial<SmtpConfig>;
    return decodeConfig(parsed);
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function smtpPublicView(config: SmtpConfig): SmtpPublicView {
  return {
    configured: Boolean(config.host && config.from),
    host: config.host,
    port: config.port,
    secure: config.secure,
    user: config.user,
    from: config.from,
    passwordSet: Boolean(config.password),
  };
}

export function validateSmtpConfig(config: SmtpConfig): string | null {
  if (!config.host.trim()) return "请填写 SMTP 服务器地址";
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    return "端口需在 1–65535 之间";
  }
  if (!isReasonableEmail(config.from)) return "请填写有效的发件人邮箱";
  if (config.user && !config.password) return "填写用户名后需要设置密码";
  if (config.password && !config.user) return "设置密码前请填写用户名";
  return null;
}

async function writeSmtpConfig(config: SmtpConfig): Promise<void> {
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [META_KEY, JSON.stringify(encodeConfig(config))],
  );
}

/** Empty password keeps the stored one unless clearPassword/clear is set. */
export async function asyncUpdateSmtpConfig(
  patch: SmtpPatch,
): Promise<{ view: SmtpPublicView; config: SmtpConfig; error?: string }> {
  const current = await asyncReadSmtpConfig();
  if (patch.clear) {
    const cleared = { ...DEFAULT_CONFIG };
    await writeSmtpConfig(cleared);
    return { config: cleared, view: smtpPublicView(cleared) };
  }
  const next: SmtpConfig = {
    host: patch.host !== undefined ? String(patch.host).trim() : current.host,
    port:
      patch.port !== undefined && String(patch.port).trim() !== ""
        ? Number(patch.port)
        : current.port,
    secure: patch.secure !== undefined ? Boolean(patch.secure) : current.secure,
    user: patch.user !== undefined ? String(patch.user).trim() : current.user,
    password: patch.clearPassword
      ? ""
      : patch.password !== undefined && patch.password !== ""
        ? String(patch.password)
        : current.password,
    from: patch.from !== undefined ? String(patch.from).trim() : current.from,
  };
  const error = validateSmtpConfig(next);
  if (error) return { config: next, view: smtpPublicView(next), error };
  await writeSmtpConfig(next);
  return { config: next, view: smtpPublicView(next) };
}

export async function asyncSendMail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<MailResult> {
  const config = await asyncReadSmtpConfig();
  if (!config.host || !config.from) return { ok: false, skipped: true };
  if (!isReasonableEmail(input.to)) return { ok: false, skipped: true };

  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth:
      config.user && config.password
        ? { user: config.user, pass: config.password }
        : undefined,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
  });
  try {
    await transport.sendMail({
      from: sanitizeHeader(config.from),
      to: sanitizeHeader(input.to),
      subject: sanitizeHeader(input.subject),
      text: input.text,
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: (error as Error).message.replace(/\s+/g, " ").slice(0, 200),
    };
  } finally {
    transport.close();
  }
}
