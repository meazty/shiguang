"use client";

import { useEffect, useState } from "react";
import { Check, Plus, Trash, X } from "@/components/ui/icons";

type Account = {
  id: string;
  username: string;
  displayName: string;
  role: "owner" | "member";
  deletionRequestedAt?: string | null;
  disabledAt?: string | null;
};

type AuthEvent = {
  id: string;
  username: string;
  method: "password" | "key";
  success: boolean;
  ip: string;
  createdAt: string;
};

type Registration = {
  id: string;
  username: string;
  displayName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};

export function AccountsPanel() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [requests, setRequests] = useState<Registration[]>([]);
  const [reviewBusy, setReviewBusy] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [events, setEvents] = useState<AuthEvent[]>([]);

  async function loadRequests() {
    const response = await fetch("/api/accounts/requests");
    if (response.ok) {
      const data = (await response.json()) as { requests?: Registration[] };
      setRequests(data.requests ?? []);
    }
  }

  async function review(id: string, action: "approve" | "reject") {
    setReviewBusy(id);
    setMessage(null);
    try {
      const response = await fetch("/api/accounts/requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "处理失败");
      setMessage(action === "approve" ? "已通过并创建账号" : "已拒绝申请");
      await Promise.all([load(), loadRequests()]);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setReviewBusy(null);
    }
  }

  async function load() {
    const response = await fetch("/api/accounts");
    if (response.ok) {
      const data = (await response.json()) as { accounts?: Account[] };
      setAccounts(data.accounts ?? []);
    }
    const eventResponse = await fetch("/api/accounts/events");
    if (eventResponse.ok) {
      const eventData = (await eventResponse.json()) as {
        events?: AuthEvent[];
      };
      setEvents(eventData.events ?? []);
    }
  }

  useEffect(() => {
    void load();
    void loadRequests();
  }, []);

  async function create() {
    if (!username.trim() || password.length < 6) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password, displayName }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "创建失败");
      setUsername("");
      setPassword("");
      setDisplayName("");
      setMessage("账号已创建");
      await load();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revokeSessions(account: Account) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/accounts/${account.id}/sessions`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "操作失败");
      setMessage(`已退出 @${account.username} 的所有设备`);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function resetAccountPassword() {
    if (!resetId || resetPassword.length < 6) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/accounts/${resetId}/reset-password`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ password: resetPassword }),
        },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "重置失败");
      setMessage("密码已重置，该账号的所有登录设备已退出");
      setResetId(null);
      setResetPassword("");
      await load();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleDisabled(account: Account) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/accounts/${account.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ disabled: !account.disabledAt }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "操作失败");
      setMessage(account.disabledAt ? "账号已启用" : "账号已禁用");
      await load();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(account: Account) {
    if (account.role === "owner") return;
    await fetch(`/api/accounts/${account.id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="pt-4">
      {requests.length > 0 && (
        <div className="mb-4 rounded-[var(--lm-radius-control)] border border-line bg-surface/50 p-2.5">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
            待审核注册 · {requests.length}
          </p>
          <div className="space-y-1.5">
            {requests.map((request) => (
              <div
                key={request.id}
                className="flex flex-wrap items-center gap-2 rounded border border-line bg-bg px-2.5 py-2"
              >
                <div className="min-w-0 flex-1 basis-[150px]">
                  <p className="truncate text-[12.5px] text-ink">
                    {request.displayName || request.username}
                  </p>
                  <p className="truncate text-[10.5px] text-faint">
                    @{request.username} ·{" "}
                    {new Date(request.createdAt).toLocaleString("zh-CN")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={reviewBusy === request.id}
                    onClick={() => void review(request.id, "reject")}
                    className="lm-btn-secondary h-7 shrink-0 gap-1 whitespace-nowrap px-2.5 text-[11px]"
                  >
                    <X size={12} />
                    拒绝
                  </button>
                  <button
                    type="button"
                    disabled={reviewBusy === request.id}
                    onClick={() => void review(request.id, "approve")}
                    className="lm-btn-accent h-7 shrink-0 gap-1 whitespace-nowrap rounded px-2.5 text-[11px] font-medium"
                  >
                    <Check size={12} />
                    通过
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {accounts.length > 0 && (
        <div className="rounded-[var(--lm-radius-control)] border border-line px-3">
          {accounts.map((account) => (
            <div
              key={account.id}
              className="flex items-center gap-2 border-t border-line py-2 first:border-t-0"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-[11px] text-muted">
                {(account.displayName || account.username).slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] text-ink">
                  {account.displayName || account.username}
                </p>
                <p className="mt-0.5 truncate text-[10.5px] text-faint">
                  @{account.username} ·{" "}
                  {account.role === "owner" ? "管理员" : "成员"}
                  {account.disabledAt ? " · 已禁用" : ""}
                  {account.deletionRequestedAt ? " · 待注销" : ""}
                </p>
              </div>
              {account.role !== "owner" && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void revokeSessions(account)}
                    className="h-7 whitespace-nowrap rounded px-2 text-[11px] text-muted hover:bg-hover hover:text-ink"
                  >
                    下线
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setResetId(account.id);
                      setResetPassword("");
                      setMessage(null);
                    }}
                    className="h-7 whitespace-nowrap rounded px-2 text-[11px] text-muted hover:bg-hover hover:text-ink"
                  >
                    重置密码
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleDisabled(account)}
                    className="h-7 whitespace-nowrap rounded px-2 text-[11px] text-muted hover:bg-hover hover:text-ink"
                  >
                    {account.disabledAt ? "启用" : "禁用"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(account)}
                    className="flex h-7 w-7 items-center justify-center rounded text-faint hover:bg-danger/10 hover:text-danger"
                    aria-label="删除账号"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {events.length > 0 && (
        <div className="mt-3 rounded-[var(--lm-radius-control)] border border-line px-3">
          <p className="py-2.5 text-[12px] font-medium text-ink">最近登录</p>
          <div className="flex flex-col">
            {events.slice(0, 6).map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between gap-3 border-t border-line py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] text-ink">
                    @{event.username || "未知"}
                  </p>
                  <p className="mt-0.5 truncate text-[10.5px] text-faint">
                    {event.method === "key" ? "密钥登录" : "密码登录"}
                    {event.ip ? ` · ${event.ip}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`inline-flex h-5 items-center rounded-full px-2 text-[10.5px] font-medium ${
                      event.success
                        ? "bg-accent/10 text-accent"
                        : "bg-danger/10 text-danger"
                    }`}
                  >
                    {event.success ? "成功" : "失败"}
                  </span>
                  <span className="whitespace-nowrap text-[10.5px] tabular-nums text-faint">
                    {new Date(event.createdAt).toLocaleString("zh-CN", {
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {resetId && (
        <div className="mt-3 rounded-[var(--lm-radius-control)] border border-line p-3">
          <p className="text-[12px] text-muted">
            为 @{accounts.find((item) => item.id === resetId)?.username} 设置新密码
          </p>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="password"
              value={resetPassword}
              onChange={(event) => setResetPassword(event.target.value)}
              placeholder="至少 6 位"
              className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[12px] outline-none placeholder:text-faint"
            />
            <button
              type="button"
              disabled={busy || resetPassword.length < 6}
              onClick={() => void resetAccountPassword()}
              className="lm-btn-accent h-8 shrink-0 px-3 text-[11.5px]"
            >
              确认重置
            </button>
            <button
              type="button"
              onClick={() => {
                setResetId(null);
                setResetPassword("");
              }}
              className="lm-btn-secondary h-8 shrink-0 px-3 text-[11.5px]"
            >
              取消
            </button>
          </div>
          <p className="mt-1.5 text-[10.5px] text-faint">
            重置后该账号的所有登录设备会被退出。
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="用户名"
          className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[12px] outline-none placeholder:text-faint"
        />
        <input
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          placeholder="显示名（可选）"
          className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[12px] outline-none placeholder:text-faint"
        />
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="密码（至少 6 位）"
          className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[12px] outline-none placeholder:text-faint"
        />
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy || !username.trim() || password.length < 6}
          className="flex h-8 shrink-0 items-center gap-1 rounded-[var(--lm-radius-control)] lm-btn-accent px-2.5 text-[12px] transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <Plus size={14} />
          创建
        </button>
      </div>
      {message && <p className="mt-2 text-[11.5px] text-muted">{message}</p>}
    </div>
  );
}
