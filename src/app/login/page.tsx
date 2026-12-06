"use client";

import { Suspense, useEffect, useState } from "react";
import { PageIcon } from "@/components/page-icon";
import { useSearchParams, useRouter } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [key, setKey] = useState("");
  const [accountMode, setAccountMode] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [app, setApp] = useState({
    name: "拾光",
    logo: null as string | null,
    description: "把散落的片刻收进一页纸",
  });

  useEffect(() => {
    fetch("/api/app-identity")
      .then((response) => response.json())
      .then((data: { identity?: typeof app }) => {
        if (data.identity) setApp(data.identity);
      })
      .catch(() => undefined);
  }, []);

  async function register() {
    if (password !== confirm) {
      setError("两次密码不一致");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password, displayName }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "注册失败");
      setNotice("注册申请已提交，等待管理员审核。");
      setRegistering(false);
      setPassword("");
      setConfirm("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (registering) {
      await register();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          accountMode
            ? { username, password, code: totpCode || undefined }
            : { key },
        ),
      });
      const data = (await response.json()) as {
        error?: string;
        totpRequired?: boolean;
        account?: {
          id?: string;
          username?: string;
          displayName?: string;
        };
      };
      if (data.totpRequired) {
        setTotpRequired(true);
        setError(null);
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "登录失败");
      if (data.account?.id) {
        const accountId = data.account.id;
        window.localStorage.setItem("shiguang:account-id", accountId);
        const key = `lumen-settings:${accountId}`;
        const raw =
          window.localStorage.getItem(key) ??
          window.localStorage.getItem("lumen-settings");
        let settings: Record<string, unknown> = {};
        if (raw) {
          try {
            settings = JSON.parse(raw) as Record<string, unknown>;
          } catch {
            settings = {};
          }
        }
        if (!settings.accountName || settings.accountName === "本地账户") {
          settings.accountName =
            data.account.displayName || data.account.username || "";
        }
        window.localStorage.setItem(key, JSON.stringify(settings));
      }
      router.replace(params.get("next") || "/");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-stage flex min-h-screen items-center justify-center px-4 py-10">
      <div className="login-orb login-orb-a" aria-hidden />
      <div className="login-orb login-orb-b" aria-hidden />
      <div className="login-orb login-orb-c" aria-hidden />
      <div className="login-grain" aria-hidden />

      <form
        onSubmit={submit}
        className="relative z-10 w-full max-w-[380px] rounded-[var(--lm-radius-modal)] border border-line bg-bg/85 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.12)] backdrop-blur-xl"
      >
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-[var(--lm-radius-card)] bg-ink text-[15px] font-semibold text-canvas">
          {app.logo ? <PageIcon icon={app.logo} size={40} /> : app.name.slice(0, 1)}
        </div>
        <h1 className="mt-4 text-[20px] font-semibold tracking-tight">{app.name}</h1>
        <p className="mt-1 text-[12.5px] leading-relaxed text-faint">
          {registering
            ? "注册后需要管理员审核，通过后即可登录。"
            : `${app.description} · ${
                accountMode
                  ? "使用账号登录，或切换到访问密钥。"
                  : "此空间已启用访问密钥，请输入密钥继续。"
              }`}
        </p>

        {registering ? (
          <>
            <input
              autoFocus
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="显示名（可选）"
              className="lm-field mt-5 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
            />
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="用户名（3–32 位字母、数字、_、-）"
              className="lm-field mt-2 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
            />
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="密码（至少 6 位）"
              className="lm-field mt-2 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
            />
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="确认密码"
              className="lm-field mt-2 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
            />
          </>
        ) : accountMode ? (
          <>
            <input
              autoFocus
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="用户名"
              className="lm-field mt-5 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
            />
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="密码"
              className="lm-field mt-2 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
            />
            {totpRequired && (
              <input
                autoFocus
                inputMode="numeric"
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value)}
                placeholder="验证码或恢复码"
                className="lm-field mt-2 h-10 w-full rounded-md px-3 text-center font-mono text-[15px] tracking-[0.3em] outline-none"
              />
            )}
          </>
        ) : (
          <input
            autoFocus
            type="password"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="访问密钥（实例或个人）"
            className="lm-field mt-5 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
          />
        )}

        {!registering && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAccountMode((value) => !value)}
              className="text-[11.5px] text-faint underline underline-offset-2 hover:text-muted"
            >
              {accountMode ? "使用访问密钥登录" : "使用用户名与密码登录"}
            </button>
            {accountMode && (
              <button
                type="button"
                onClick={() => {
                  setRegistering(true);
                  setError(null);
                  setNotice(null);
                }}
                className="text-[11.5px] text-faint underline underline-offset-2 hover:text-muted"
              >
                注册账号
              </button>
            )}
          </div>
        )}

        {registering && (
          <button
            type="button"
            onClick={() => setRegistering(false)}
            className="mt-3 text-[11.5px] text-faint underline underline-offset-2 hover:text-muted"
          >
            返回登录
          </button>
        )}

        {notice && <p className="mt-2 text-[12px] text-accent">{notice}</p>}
        {!notice && !error && params.get("expired") === "1" && (
          <p className="mt-2 text-[12px] text-faint">
            登录状态已失效，请重新登录。
          </p>
        )}
        {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}

        <button
          type="submit"
          disabled={
            busy ||
            (registering
              ? !username || !password || !confirm
              : accountMode
                ? !username || !password
                : !key)
          }
          className="lm-btn-accent mt-4 h-10 w-full rounded-md text-[13px] font-medium"
        >
          {busy ? "处理中…" : registering ? "提交注册申请" : "进入"}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <LoginForm />
    </Suspense>
  );
}
