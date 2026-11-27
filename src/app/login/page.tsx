"use client";

import { Suspense, useEffect, useState } from "react";
import { PageIcon } from "@/components/page-icon";
import { useSearchParams, useRouter } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [key, setKey] = useState("");
  const [accountMode, setAccountMode] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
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

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(accountMode ? { username, password } : { key }),
      });
      const data = (await response.json()) as {
        error?: string;
        account?: { id?: string };
      };
      if (!response.ok) throw new Error(data.error ?? "登录失败");
      if (data.account?.id) {
        window.localStorage.setItem("shiguang:account-id", data.account.id);
      }
      router.replace(params.get("next") || "/");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-[360px] rounded-[var(--lm-radius-modal)] border border-line bg-bg p-6 shadow-sm"
      >
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-[var(--lm-radius-card)] bg-ink text-[15px] font-semibold text-canvas">
          {app.logo ? <PageIcon icon={app.logo} size={40} /> : app.name.slice(0, 1)}
        </div>
        <h1 className="mt-4 text-[20px] font-semibold tracking-tight">{app.name}</h1>
        <p className="mt-1 text-[12.5px] leading-relaxed text-faint">
          {app.description} ·{" "}
          {accountMode ? "使用账号登录，或切换到访问密钥。" : "此空间已启用访问密钥，请输入密钥继续。"}
        </p>
        {accountMode ? (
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
          </>
        ) : (
          <input
            autoFocus
            type="password"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="访问密钥"
            className="lm-field mt-5 h-10 w-full rounded-md px-3 text-[13.5px] outline-none"
          />
        )}
        <button
          type="button"
          onClick={() => setAccountMode((value) => !value)}
          className="mt-3 text-[11.5px] text-faint underline underline-offset-2 hover:text-muted"
        >
          {accountMode ? "使用访问密钥登录" : "使用用户名与密码登录"}
        </button>
        {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}
        <button
          type="submit"
          disabled={busy || (accountMode ? !username || !password : !key)}
          className="mt-4 h-10 w-full rounded-md bg-ink text-[13px] font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "验证中…" : "进入"}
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