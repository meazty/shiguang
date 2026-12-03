"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Link2, Trash2, User } from "@/components/ui/icons";
import { Select } from "@/components/ui/controls";
import { Modal } from "./modal";

type Permission = "viewer" | "commenter";
type MemberRole = Permission | "editor";

type ShareInfo = {
  token: string;
  permission: Permission;
  expiresAt: string | null;
  hasKey: boolean;
  createdAt: string;
};

type MemberShare = {
  accountId: string;
  username: string;
  name: string;
  role: MemberRole;
};

type AccountSuggestion = {
  accountId: string;
  username: string;
  name: string;
};

const PERMISSION_OPTIONS = [
  { value: "viewer", label: "只读" },
  { value: "commenter", label: "可评论" },
];

const MEMBER_ROLE_OPTIONS = [
  ...PERMISSION_OPTIONS,
  { value: "editor", label: "可编辑" },
];

const EXPIRY_OPTIONS = [
  { value: "never", label: "永久有效" },
  { value: "1", label: "1 天" },
  { value: "7", label: "7 天" },
  { value: "30", label: "30 天" },
] as const;

export function ShareDialog({
  pageId,
  open,
  onClose,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [shares, setShares] = useState<ShareInfo[]>([]);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<MemberShare[]>([]);
  const [canManageMembers, setCanManageMembers] = useState(true);
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState<MemberRole>("viewer");
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberMessage, setMemberMessage] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<AccountSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const memberFormRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setCopiedToken(null);
    setMessage(null);
    setKeyDrafts({});
    setMemberName("");
    setMemberMessage(null);
    setSuggestions([]);
    setSuggestOpen(false);
    fetch(`/api/pages/${pageId}/member-shares`)
      .then(async (response) => {
        if (!response.ok) {
          setCanManageMembers(false);
          return;
        }
        const data = (await response.json()) as { members?: MemberShare[] };
        setMembers(data.members ?? []);
        setCanManageMembers(true);
      })
      .catch(() => setCanManageMembers(false));
    fetch(`/api/pages/${pageId}/share`)
      .then((r) => r.json())
      .then((data: { shares?: ShareInfo[] }) => setShares(data.shares ?? []))
      .catch(() => setShares([]));
  }, [open, pageId]);

  useEffect(() => {
    if (!open || !canManageMembers) return;
    const query = memberName.trim();
    if (!query) {
      setSuggestions([]);
      setSuggestOpen(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(
        `/api/pages/${pageId}/member-shares/search?q=${encodeURIComponent(query)}`,
        { signal: controller.signal },
      )
        .then((response) => (response.ok ? response.json() : { users: [] }))
        .then((data: { users?: AccountSuggestion[] }) => {
          setSuggestions(data.users ?? []);
          setSuggestOpen(true);
        })
        .catch(() => {
          /* aborted or offline */
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [memberName, open, pageId, canManageMembers]);

  useEffect(() => {
    if (!suggestOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!memberFormRef.current?.contains(event.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [suggestOpen]);

  function urlFor(link: ShareInfo): string {
    return typeof window !== "undefined"
      ? `${window.location.origin}/s/${link.token}`
      : "";
  }

  function expiryValueOf(link: ShareInfo): string {
    if (!link.expiresAt) return "never";
    const days = Math.max(
      1,
      Math.ceil((new Date(link.expiresAt).getTime() - Date.now()) / 86400000),
    );
    if (days <= 1) return "1";
    if (days <= 7) return "7";
    return "30";
  }

  function expiryIso(value: string): string | null {
    if (value === "never") return null;
    return new Date(Date.now() + Number(value) * 86400000).toISOString();
  }

  async function postLink(
    body: Record<string, unknown>,
    successMessage: string,
  ) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/pages/${pageId}/share`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as {
        shares?: ShareInfo[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "保存失败");
      setShares(data.shares ?? []);
      setMessage(successMessage);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function createLink() {
    return postLink({}, "已创建新的分享链接");
  }

  function saveLink(
    token: string,
    patch: {
      permission?: Permission;
      expiry?: string;
      accessKey?: string;
    },
  ) {
    const body: Record<string, unknown> = { token };
    if (patch.permission) body.permission = patch.permission;
    if (patch.expiry !== undefined) body.expiresAt = expiryIso(patch.expiry);
    if (patch.accessKey !== undefined) body.accessKey = patch.accessKey;
    return postLink(body, "已保存").then(() => {
      if (patch.accessKey !== undefined) {
        setKeyDrafts((prev) => ({ ...prev, [token]: "" }));
      }
    });
  }

  async function revokeLink(token: string) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/pages/${pageId}/share?token=${encodeURIComponent(token)}`,
        { method: "DELETE" },
      );
      const data = (await response.json()) as { shares?: ShareInfo[] };
      if (response.ok) setShares(data.shares ?? []);
      setMessage("已撤销该链接");
    } finally {
      setBusy(false);
    }
  }

  async function addMember(pickedUsername?: string) {
    const username = (pickedUsername ?? memberName).trim();
    if (!username || memberBusy) return;
    setMemberBusy(true);
    setMemberMessage(null);
    try {
      const response = await fetch(`/api/pages/${pageId}/member-shares`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, role: memberRole }),
      });
      const data = (await response.json()) as {
        members?: MemberShare[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "添加失败");
      setMembers(data.members ?? []);
      setMemberName("");
      setSuggestions([]);
      setSuggestOpen(false);
    } catch (error) {
      setMemberMessage((error as Error).message);
    } finally {
      setMemberBusy(false);
    }
  }

  async function updateMemberRole(member: MemberShare, role: MemberRole) {
    if (memberBusy || member.role === role) return;
    setMemberBusy(true);
    setMemberMessage(null);
    try {
      const response = await fetch(`/api/pages/${pageId}/member-shares`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: member.username, role }),
      });
      const data = (await response.json()) as {
        members?: MemberShare[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "更新失败");
      setMembers(data.members ?? []);
    } catch (error) {
      setMemberMessage((error as Error).message);
    } finally {
      setMemberBusy(false);
    }
  }

  async function removeMember(accountId: string) {
    if (memberBusy) return;
    setMemberBusy(true);
    setMemberMessage(null);
    try {
      const response = await fetch(
        `/api/pages/${pageId}/member-shares?accountId=${encodeURIComponent(accountId)}`,
        { method: "DELETE" },
      );
      const data = (await response.json()) as { members?: MemberShare[] };
      if (response.ok) setMembers(data.members ?? []);
    } finally {
      setMemberBusy(false);
    }
  }

  async function copyLink(link: ShareInfo) {
    await navigator.clipboard.writeText(urlFor(link));
    setCopiedToken(link.token);
    setTimeout(
      () =>
        setCopiedToken((current) =>
          current === link.token ? null : current,
        ),
      1600,
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="分享页面" width={540}>
      {canManageMembers && (
        <>
          <form
            className="flex gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              setSuggestOpen(false);
              void addMember();
            }}
          >
            <div ref={memberFormRef} className="relative min-w-0 flex-1">
              <input
                value={memberName}
                onChange={(event) => setMemberName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSuggestOpen(false);
                }}
                placeholder="输入用户名或姓名搜索"
                className="lm-field h-8 w-full px-2.5 text-[12.5px] outline-none placeholder:text-faint"
              />
              {suggestOpen && (
                <div className="lm-popover absolute left-0 top-full z-40 mt-1 w-full p-1">
                  {suggestions.length > 0 ? (
                    suggestions.map((candidate) => (
                      <button
                        key={candidate.accountId}
                        type="button"
                        onClick={() => void addMember(candidate.username)}
                        className="flex h-7 w-full items-center gap-1.5 rounded-[var(--lm-radius-control)] px-2 text-left transition-colors hover:bg-hover"
                      >
                        <User size={12} className="shrink-0 text-faint" />
                        <span className="min-w-0 flex-1 truncate text-[12px] text-ink">
                          {candidate.name}
                        </span>
                        <span className="truncate text-[11px] text-faint">
                          @{candidate.username}
                        </span>
                        {members.some(
                          (member) =>
                            member.accountId === candidate.accountId,
                        ) && (
                          <span className="text-[10.5px] text-faint">
                            已添加
                          </span>
                        )}
                      </button>
                    ))
                  ) : (
                    <p className="px-2 py-1.5 text-[11.5px] text-faint">
                      未找到匹配的账号
                    </p>
                  )}
                </div>
              )}
            </div>
            <Select
              value={memberRole}
              size="md"
              width={88}
              ariaLabel="成员分享权限"
              options={MEMBER_ROLE_OPTIONS}
              disabled={memberBusy}
              onChange={(value) => setMemberRole(value as MemberRole)}
            />
            <button
              type="submit"
              disabled={memberBusy || !memberName.trim()}
              className="lm-btn-accent h-8 shrink-0 px-3 text-[12.5px] font-medium disabled:opacity-50"
            >
              添加
            </button>
          </form>
          {memberMessage && (
            <p className="mt-1.5 text-[11.5px] text-danger">{memberMessage}</p>
          )}
        </>
      )}

      <div className="mt-4">
        <p className="text-[11px] font-medium text-faint">谁可以访问</p>
        <ul className="mt-1.5 space-y-1.5">
          <li className="overflow-hidden rounded-[var(--lm-radius-control)] border border-line">
            <div className="flex h-10 items-center gap-2 px-2.5">
              <Link2 size={14} className="shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] text-ink">
                  获得链接的任何人
                </p>
                <p className="truncate text-[10.5px] text-faint">
                  {shares.length > 0
                    ? `${shares.length} 个链接 · 无需登录`
                    : "尚未创建分享链接"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void createLink()}
                disabled={busy}
                className="lm-btn-accent h-7 shrink-0 rounded-md px-2.5 text-[12px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {shares.length > 0 ? "新建链接" : "创建链接"}
              </button>
            </div>
            {shares.map((link) => (
              <div
                key={link.token}
                className="border-t border-line px-2.5 py-2"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={urlFor(link)}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label="分享链接"
                    className="min-w-0 flex-1 bg-transparent text-[11.5px] text-muted outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void copyLink(link)}
                    className="ghost-btn h-7 w-7 shrink-0 justify-center p-0"
                    title="复制链接"
                    aria-label="复制分享链接"
                  >
                    {copiedToken === link.token ? (
                      <Check size={13} />
                    ) : (
                      <Copy size={13} />
                    )}
                  </button>
                  <Select
                    value={link.permission}
                    size="sm"
                    width={78}
                    ariaLabel="链接访问权限"
                    options={PERMISSION_OPTIONS}
                    disabled={busy}
                    onChange={(value) =>
                      void saveLink(link.token, {
                        permission: value as Permission,
                      })
                    }
                  />
                  <button
                    type="button"
                    onClick={() => void revokeLink(link.token)}
                    disabled={busy}
                    className="ghost-btn h-7 w-7 shrink-0 justify-center p-0 text-faint hover:text-danger"
                    title="撤销链接"
                    aria-label="撤销分享链接"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10.5px] text-faint">有效期</span>
                    <Select
                      value={expiryValueOf(link)}
                      size="sm"
                      width={104}
                      ariaLabel="链接有效期"
                      options={[...EXPIRY_OPTIONS]}
                      disabled={busy}
                      onChange={(value) =>
                        void saveLink(link.token, { expiry: value })
                      }
                    />
                  </label>
                  <label className="flex min-w-[190px] flex-1 flex-col gap-1">
                    <span className="text-[10.5px] text-faint">
                      访问密钥
                      {link.hasKey
                        ? "（已设置，输入新密钥可替换）"
                        : "（可选）"}
                    </span>
                    <div className="flex gap-1.5">
                      <input
                        type="password"
                        value={keyDrafts[link.token] ?? ""}
                        onChange={(event) =>
                          setKeyDrafts((prev) => ({
                            ...prev,
                            [link.token]: event.target.value,
                          }))
                        }
                        placeholder={
                          link.hasKey ? "输入新密钥可替换" : "留空表示不需要密钥"
                        }
                        className="lm-field h-7 min-w-0 flex-1 px-2 text-[12px] outline-none placeholder:text-faint"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void saveLink(link.token, {
                            accessKey: keyDrafts[link.token] ?? "",
                          })
                        }
                        disabled={busy || !(keyDrafts[link.token] ?? "").trim()}
                        className="ghost-btn h-7 shrink-0 border border-line bg-canvas px-2 text-[12px] hover:bg-hover"
                      >
                        保存
                      </button>
                    </div>
                  </label>
                </div>
              </div>
            ))}
          </li>

          {members.map((member) => (
            <li
              key={member.accountId}
              className="flex h-9 items-center gap-2 rounded-[var(--lm-radius-control)] border border-line px-2.5"
            >
              <User size={14} className="shrink-0 text-faint" />
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">
                {member.name}
                <span className="ml-1.5 text-[11.5px] text-faint">
                  @{member.username}
                </span>
              </span>
              <Select
                value={member.role}
                size="sm"
                width={80}
                ariaLabel={`${member.name} 的分享权限`}
                options={MEMBER_ROLE_OPTIONS}
                disabled={memberBusy}
                onChange={(value) =>
                  void updateMemberRole(member, value as MemberRole)
                }
              />
              <button
                type="button"
                onClick={() => void removeMember(member.accountId)}
                disabled={memberBusy}
                className="text-[11.5px] text-faint transition-colors hover:text-danger disabled:opacity-50"
              >
                移除
              </button>
            </li>
          ))}
        </ul>
        {message && <p className="mt-1.5 text-[11.5px] text-faint">{message}</p>}
      </div>
    </Modal>
  );
}
