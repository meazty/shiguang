"use client";

import { useEffect, useState } from "react";
import { Plus, Trash } from "@/components/ui/icons";

type Role = "viewer" | "commenter" | "editor" | "manager";
type Member = {
  id: string;
  name: string;
  email: string;
  role: Role;
  accountId: string | null;
};
type Account = { id: string; username: string; displayName: string };

const ROLES: Array<{ value: Role; label: string }> = [
  { value: "viewer", label: "查看" },
  { value: "commenter", label: "评论" },
  { value: "editor", label: "编辑" },
  { value: "manager", label: "管理" },
];

export function WorkspaceMembers({ workspaceId }: { workspaceId: string }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const response = await fetch(`/api/workspaces/${workspaceId}/members`);
    if (response.ok) {
      const data = (await response.json()) as { members?: Member[] };
      setMembers(data.members ?? []);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  async function add() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, role }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "添加失败");
      setName("");
      setEmail("");
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function patch(member: Member, next: Partial<Member>) {
    setMembers((list) =>
      list.map((item) => (item.id === member.id ? { ...item, ...next } : item)),
    );
    await fetch(`/api/workspaces/${workspaceId}/members/${member.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(next),
    });
  }

  async function remove(member: Member) {
    await fetch(`/api/workspaces/${workspaceId}/members/${member.id}`, {
      method: "DELETE",
    });
    await load();
  }

  return (
    <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
      <p className="text-[13.5px] font-medium text-ink">成员与角色</p>
      <p className="mt-1 text-[12px] leading-relaxed text-faint">
        角色用于协作约定与后续权限校验；当前本机账号始终拥有管理权限。
      </p>

      {members.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-[var(--lm-radius-control)] border border-line">
          {members.map((member) => (
            <div
              key={member.id}
              className="flex items-center gap-2 border-b border-line px-2.5 py-2 last:border-0"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-[11px] text-muted">
                {member.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] text-ink">{member.name}</p>
                {member.email && (
                  <p className="truncate text-[10.5px] text-faint">
                    {member.email}
                  </p>
                )}
              </div>
              <select
                value={member.accountId ?? ""}
                onChange={(event) =>
                  void patch(member, {
                    accountId: event.target.value || null,
                  } as Partial<Member>)
                }
                className="h-7 max-w-[110px] rounded-[var(--lm-radius-control)] border border-line bg-canvas px-1.5 text-[11.5px] text-muted outline-none"
                aria-label="绑定账号"
              >
                <option value="">未绑定</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.displayName || account.username}
                  </option>
                ))}
              </select>
              <select
                value={member.role}
                onChange={(event) =>
                  void patch(member, { role: event.target.value as Role })
                }
                className="h-7 rounded-[var(--lm-radius-control)] border border-line bg-canvas px-1.5 text-[11.5px] text-muted outline-none"
              >
                {ROLES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void remove(member)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-faint transition-colors hover:bg-danger/10 hover:text-danger"
                aria-label="移除成员"
              >
                <Trash size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="成员名称"
          className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[12px] outline-none placeholder:text-faint"
        />
        <input
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="邮箱（可选）"
          className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[12px] outline-none placeholder:text-faint"
        />
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as Role)}
          className="h-8 shrink-0 rounded-[var(--lm-radius-control)] border border-line bg-canvas px-2 text-[12px] text-muted outline-none"
        >
          {ROLES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy || !name.trim()}
          className="flex h-8 shrink-0 items-center gap-1 rounded-[var(--lm-radius-control)] bg-ink px-2.5 text-[12px] text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <Plus size={14} />
          添加
        </button>
      </div>
      {error && <p className="mt-2 text-[11.5px] text-danger">{error}</p>}
    </div>
  );
}
