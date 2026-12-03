"use client";

import { useEffect, useRef, useState } from "react";
import { loadSettings } from "@/lib/settings";
import { splitMentions } from "@/lib/mention";
import { cn } from "@/lib/utils";

type MentionUser = { accountId: string; username: string; name: string };

export function MentionText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <span className={className}>
      {splitMentions(text).map((segment, index) =>
        segment.mention ? (
          <span key={index} className="font-medium text-accent">
            {segment.text}
          </span>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  );
}

export function MentionTextarea({
  value,
  onChange,
  onSend,
  endpoint,
  rows = 3,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  endpoint: string;
  rows?: number;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tokenRef = useRef<{ start: number; query: string } | null>(null);
  const [users, setUsers] = useState<MentionUser[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  function tokenAt(el: HTMLTextAreaElement) {
    const caret = el.selectionStart ?? 0;
    const before = el.value.slice(0, caret);
    const match = /(^|[\s(（])@([\p{L}\p{N}_.-]{1,24})$/u.exec(before);
    if (!match) return null;
    return { start: caret - match[2].length - 1, query: match[2] };
  }

  function handleChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
    const el = event.target;
    onChange(el.value);
    const token = tokenAt(el);
    tokenRef.current = token;
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!token || !token.query) {
      setOpen(false);
      setUsers([]);
      return;
    }
    const query = token.query;
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`${endpoint}?q=${encodeURIComponent(query)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { users?: MentionUser[] };
        const list = data.users ?? [];
        setUsers(list);
        setActive(0);
        setOpen(list.length > 0);
      } catch {
        /* 输入过程中的查询失败不打断评论 */
      }
    }, 140);
  }

  function pick(user: MentionUser) {
    const el = ref.current;
    const token = tokenRef.current;
    if (!el || !token) return;
    const caret = el.selectionStart ?? value.length;
    const next = `${value.slice(0, token.start)}@${user.username} ${value.slice(caret)}`;
    onChange(next);
    setOpen(false);
    setUsers([]);
    const position = token.start + user.username.length + 2;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(position, position);
    });
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (open && users.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((index) => (index + 1) % users.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((index) => (index - 1 + users.length) % users.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pick(users[active]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
    }
    const send =
      (event.metaKey || event.ctrlKey) ||
      (!loadSettings().enterNewline && !event.shiftKey);
    if (send && event.key === "Enter") {
      event.preventDefault();
      onSend();
    }
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => setOpen(false)}
        rows={rows}
        placeholder={placeholder}
        className={cn(
          "lm-field w-full resize-none rounded-md px-2.5 py-2 text-[13px] outline-none placeholder:text-faint",
          className,
        )}
      />
      {open && (
        <div className="absolute inset-x-2 bottom-full z-50 mb-1 overflow-hidden rounded-md border border-line bg-surface py-1 shadow-[var(--lm-shadow)]">
          {users.map((user, index) => (
            <button
              key={user.accountId}
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                pick(user);
              }}
              className={cn(
                "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] transition-colors",
                index === active ? "bg-hover text-ink" : "text-muted",
              )}
            >
              <span className="truncate">{user.name}</span>
              <span className="ml-auto shrink-0 text-[11px] text-faint">
                @{user.username}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
