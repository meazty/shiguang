"use client";

import { useCallback, useEffect, useState } from "react";
import { Toggle } from "@/components/ui/controls";
import type { QuietHours } from "@/lib/quiet-hours";

type AccountMail = {
  email: string;
  emailNotifications: boolean;
  smtpConfigured: boolean;
};

type SmtpView = {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  from: string;
  passwordSet: boolean;
};

const input =
  "lm-field h-8 w-full px-2.5 text-[12.5px] outline-none placeholder:text-faint";

function Row({
  label,
  desc,
  children,
}: {
  label: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-line py-3.5 last:border-0 md:flex-row md:items-start md:justify-between md:gap-10">
      <div className="min-w-0 pt-0.5">
        <p className="text-[14px] font-medium text-ink">{label}</p>
        {desc && (
          <p className="mt-0.5 text-[12px] leading-relaxed text-faint">{desc}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function EmailNotificationSettings() {
  const [state, setState] = useState<AccountMail | null>(null);
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/account/notifications", {
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as AccountMail;
    setState(data);
    setEmail(data.email);
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("shiguang:smtp-refresh", refresh);
    return () => window.removeEventListener("shiguang:smtp-refresh", refresh);
  }, [load]);

  const save = async (patch: Partial<AccountMail>) => {
    setSaving(true);
    setNotice("");
    try {
      const response = await fetch("/api/account/notifications", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await response.json().catch(() => ({}))) as
        | AccountMail
        | { error?: string };
      if (!response.ok) {
        setNotice(("error" in data && data.error) || "保存失败");
        return;
      }
      setState(data as AccountMail);
      setEmail((data as AccountMail).email);
      setNotice("已保存");
      setTimeout(() => setNotice(""), 2000);
    } finally {
      setSaving(false);
    }
  };

  if (!state) return null;
  const enabled = state.emailNotifications && state.smtpConfigured;

  return (
    <div>
      <Row
        label="接收邮箱"
        desc={
          state.smtpConfigured
            ? "被 @ 或页面有新回复时，发送一次摘要邮件"
            : "需管理员先在下方配置邮件服务"
        }
      >
        <div className="flex items-center gap-2">
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className={`${input} w-[220px]`}
          />
          <button
            type="button"
            className="lm-btn-secondary h-8 px-3 text-[12px]"
            disabled={saving || email.trim() === state.email}
            onClick={() => void save({ email: email.trim() })}
          >
            保存
          </button>
        </div>
      </Row>
      <Row label="邮件提醒" desc="关闭后仍保留站内通知与桌面提醒">
        <div className={state.smtpConfigured ? "" : "pointer-events-none opacity-50"}>
          <Toggle
            label="邮件提醒"
            checked={enabled}
            onChange={(checked) => void save({ emailNotifications: checked })}
          />
        </div>
      </Row>
      {notice && (
        <p className="pt-1 text-[11.5px] text-faint" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

function deviceTimezone(fallback: string): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || fallback;
  } catch {
    return fallback;
  }
}

export function QuietHoursSettings() {
  const [quiet, setQuiet] = useState<QuietHours | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/account/notifications", {
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { quietHours?: QuietHours };
    if (!data.quietHours) return;
    setQuiet(data.quietHours);
    try {
      window.localStorage.setItem(
        "shiguang:quiet-hours",
        JSON.stringify(data.quietHours),
      );
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (next: QuietHours) => {
    setQuiet(next);
    setNotice("");
    try {
      const timezone = deviceTimezone(next.timezone);
      const response = await fetch("/api/account/notifications", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quietHours: { ...next, timezone } }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        quietHours?: QuietHours;
        error?: string;
      };
      if (!response.ok || !data.quietHours) {
        setNotice(data.error || "保存失败");
        return;
      }
      setQuiet(data.quietHours);
      try {
        window.localStorage.setItem(
          "shiguang:quiet-hours",
          JSON.stringify(data.quietHours),
        );
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new Event("shiguang:notifications-refresh"));
      setNotice("已保存");
      setTimeout(() => setNotice(""), 2000);
    } catch {
      setNotice("保存失败");
    }
  };

  if (!quiet) return null;
  const zone = deviceTimezone(quiet.timezone);

  return (
    <div>
      <Row
        label="免打扰时段"
        desc="时段内暂停邮件与桌面提醒，站内通知照常保留"
      >
        <Toggle
          label="免打扰时段"
          checked={quiet.enabled}
          onChange={(enabled) => void save({ ...quiet, enabled })}
        />
      </Row>
      {quiet.enabled && (
        <Row label="时段" desc={`按当前设备时区（${zone}），跨午夜会自动按夜间处理`}>
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={quiet.start}
              aria-label="免打扰开始时间"
              onChange={(event) => {
                const start = event.target.value;
                if (start) void save({ ...quiet, start });
              }}
              className={`${input} w-[108px]`}
            />
            <span className="text-[12px] text-faint">至</span>
            <input
              type="time"
              value={quiet.end}
              aria-label="免打扰结束时间"
              onChange={(event) => {
                const end = event.target.value;
                if (end) void save({ ...quiet, end });
              }}
              className={`${input} w-[108px]`}
            />
          </div>
        </Row>
      )}
      {notice && (
        <p className="pt-1 text-[11.5px] text-faint" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11.5px] text-faint">{label}</span>
      {children}
      {hint && <span className="text-[10.5px] text-faint/80">{hint}</span>}
    </label>
  );
}

export function SmtpSettings() {
  const [view, setView] = useState<SmtpView | null>(null);
  const [host, setHost] = useState("");
  const [port, setPort] = useState("587");
  const [secure, setSecure] = useState(false);
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const apply = (data: SmtpView) => {
    setView(data);
    setHost(data.host);
    setPort(String(data.port));
    setSecure(data.secure);
    setUser(data.user);
    setPassword("");
    setFrom(data.from);
  };

  const load = useCallback(async () => {
    const response = await fetch("/api/settings/smtp", { cache: "no-store" });
    if (!response.ok) return;
    const data = (await response.json()) as { smtp: SmtpView };
    apply(data.smtp);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/settings/smtp", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          host,
          port,
          secure,
          user,
          from,
          ...(password ? { password } : {}),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        smtp?: SmtpView;
        error?: string;
      };
      if (!response.ok || !data.smtp) {
        setNotice(data.error || "保存失败");
        return;
      }
      apply(data.smtp);
      setNotice("已保存");
      window.dispatchEvent(new Event("shiguang:smtp-refresh"));
      setTimeout(() => setNotice(""), 2000);
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/settings/smtp", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clear: true }),
      });
      if (!response.ok) {
        setNotice("停用失败");
        return;
      }
      const data = (await response.json()) as { smtp: SmtpView };
      apply(data.smtp);
      setNotice("已停用邮件服务");
      window.dispatchEvent(new Event("shiguang:smtp-refresh"));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/settings/smtp/test", {
        method: "POST",
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      setNotice(
        response.ok && data.ok
          ? "测试邮件已发送，请查收"
          : data.error || "发送失败",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!view) return null;

  return (
    <div className="pt-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="服务器地址">
          <input
            value={host}
            onChange={(event) => setHost(event.target.value)}
            placeholder="smtp.example.com"
            className={input}
          />
        </Field>
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <Field label="端口">
            <input
              value={port}
              onChange={(event) => setPort(event.target.value)}
              inputMode="numeric"
              placeholder="587"
              className={input}
            />
          </Field>
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">加密连接</span>
            <div className="flex h-8 items-center">
              <Toggle
                label="加密连接"
                checked={secure}
                onChange={(checked) => setSecure(checked)}
              />
            </div>
          </div>
        </div>
        <Field label="用户名" hint="留空表示不认证">
          <input
            value={user}
            onChange={(event) => setUser(event.target.value)}
            placeholder="notifications@example.com"
            className={input}
          />
        </Field>
        <Field
          label="密码"
          hint={view.passwordSet ? "已保存，留空不修改" : "SMTP 授权码或密码"}
        >
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={view.passwordSet ? "已保存" : ""}
            autoComplete="new-password"
            className={input}
          />
        </Field>
        <Field label="发件人邮箱" hint="发送通知时使用的地址">
          <input
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            placeholder="notifications@example.com"
            className={input}
          />
        </Field>
        <div className="flex flex-col gap-1">
          <span className="invisible text-[11.5px]" aria-hidden="true">
            操作
          </span>
          <div className="flex h-8 items-center gap-2">
            <button
              type="button"
              className="lm-btn-secondary h-8 px-3 text-[12px]"
              disabled={busy}
              onClick={() => void save()}
            >
              保存
            </button>
            <button
              type="button"
              className="lm-btn-secondary h-8 px-3 text-[12px]"
              disabled={busy || !view.configured}
              onClick={() => void test()}
            >
              发送测试邮件
            </button>
            {view.configured && (
              <button
                type="button"
                className="lm-btn-secondary h-8 px-3 text-[12px]"
                disabled={busy}
                onClick={() => void disable()}
              >
                停用
              </button>
            )}
          </div>
        </div>
      </div>
      <p className="pt-2 text-[11px] leading-relaxed text-faint">
        密码使用实例密钥加密保存，保存后不再回显；测试邮件发送到你在「接收邮箱」中填写的地址。
      </p>
      {notice && (
        <p className="pt-1 text-[11.5px] text-faint" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
