"use client";

import { useEffect, useState } from "react";

type Status = {
  username: string;
  changedAt: string | null;
  nextChangeAt: string | null;
};

export function UsernameSetting() {
  const [status, setStatus] = useState<Status | null>(null);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/account/username")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Status | null) => {
        if (!data) return;
        setStatus(data);
        setValue(data.username);
      })
      .catch(() => undefined);
  }, []);

  if (!status) return null;
  const locked = Boolean(
    status.nextChangeAt && new Date(status.nextChangeAt).getTime() > Date.now(),
  );

  return (
    <div className="pt-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] text-faint">登录账号</p>
          <p className="mt-0.5 truncate font-mono text-[13px] text-ink">
            @{status.username}
          </p>
        </div>
        {!editing && (
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setEditing(true);
              setValue(status.username);
              setError(null);
              setMessage(null);
            }}
            className="lm-btn-secondary h-8 shrink-0 px-3 text-[11.5px]"
          >
            {locked ? "本月已修改" : "修改"}
          </button>
        )}
      </div>

      {editing ? (
        <div className="mt-2 flex items-center gap-2">
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="lm-field h-9 min-w-0 flex-1 rounded-md px-3 font-mono text-[12.5px] outline-none"
            placeholder="3–32 位字母、数字、_ 或 -"
          />
          <button
            type="button"
            disabled={busy || !value.trim()}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const response = await fetch("/api/account/username", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ username: value }),
                });
                const data = (await response.json()) as {
                  error?: string;
                  username?: string;
                  nextChangeAt?: string;
                };
                if (!response.ok) throw new Error(data.error ?? "修改失败");
                setStatus({
                  username: data.username ?? value,
                  changedAt: new Date().toISOString(),
                  nextChangeAt: data.nextChangeAt ?? null,
                });
                setEditing(false);
                setMessage("登录账号已更新");
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="lm-btn-accent h-9 shrink-0 px-3 text-[12px]"
          >
            保存
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="lm-btn-secondary h-9 shrink-0 px-3 text-[12px]"
          >
            取消
          </button>
        </div>
      ) : (
        <p className="mt-1 text-[11px] leading-relaxed text-faint">
          {locked && status.nextChangeAt
            ? `每月可修改一次，下次可修改：${new Date(status.nextChangeAt).toLocaleDateString("zh-CN")}`
            : "修改前会校验账号是否已存在，每月只能修改一次。"}
        </p>
      )}
      {error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
      {message && <p className="mt-1 text-[11px] text-accent">{message}</p>}
    </div>
  );
}
