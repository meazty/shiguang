"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Bell, Check, Clock, Lock, MessageSquare, Trash, X } from "@/components/ui/icons";
import { Modal } from "@/components/page/modal";
import { formatDateTime } from "@/lib/format";
import { loadSettings } from "@/lib/settings";
import { isWithinQuietHours, parseQuietHours } from "@/lib/quiet-hours";
import { relativeTime } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { RepeatRule } from "@/lib/notifications";

type NotificationItem = {
  id: string;
  pageId: string | null;
  title: string;
  body: string;
  url: string | null;
  dueAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  repeat: RepeatRule;
  createdAt: string;
};

type CommentNotificationItem = {
  id: string;
  pageId: string;
  pageTitle: string;
  commentId: string;
  kind: "mention" | "reply";
  actorId: string | null;
  actorName: string | null;
  actorUsername: string | null;
  preview: string;
  readAt: string | null;
  createdAt: string;
};

export function ReminderDialog({
  open,
  onClose,
  pageId,
  pageTitle,
}: {
  open: boolean;
  onClose: () => void;
  pageId: string;
  pageTitle: string;
}) {
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [repeat, setRepeat] = useState<RepeatRule>("none");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const date = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    setValue(
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`,
    );
    setNote("");
    setRepeat("none");
    setMessage(null);
  }, [open]);

  function preset(date: Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    setValue(
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`,
    );
  }

  const tonight = () => {
    const date = new Date();
    date.setHours(20, 0, 0, 0);
    if (date.getTime() < Date.now()) date.setDate(date.getDate() + 1);
    return date;
  };
  const tomorrow = () => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(9, 0, 0, 0);
    return date;
  };

  async function save() {
    if (!value) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pageId,
          dueAt: new Date(value).toISOString(),
          body: note,
          repeat,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "设置提醒失败");
      setMessage("已设置提醒");
      setTimeout(onClose, 600);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="提醒我"
      width={380}
      footer={
        <div className="flex items-center justify-end gap-2">
          {message && <span className="mr-auto text-[11.5px] text-danger">{message}</span>}
          <button
            type="button"
            onClick={onClose}
            className="lm-btn-secondary transition-colors"
          >
            取消
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy || !value}
            className="h-8 rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            设置提醒
          </button>
        </div>
      }
    >
      <p className="text-[12.5px] leading-relaxed text-faint">
        到点后会在右上角通知中心提醒，并可在应用打开时发送桌面通知。
      </p>
      <p className="mt-3 truncate rounded-[var(--lm-radius-control)] bg-surface px-2.5 py-2 text-[12.5px] text-muted">
        {pageTitle.trim() || "未命名"}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[
          { label: "1 小时后", get: () => new Date(Date.now() + 60 * 60 * 1000) },
          { label: "今晚 20:00", get: tonight },
          { label: "明天 09:00", get: tomorrow },
          {
            label: "下周一九点",
            get: () => {
              const date = new Date();
              const day = date.getDay();
              const delta = day === 1 ? 7 : (8 - day) % 7;
              date.setDate(date.getDate() + delta);
              date.setHours(9, 0, 0, 0);
              return date;
            },
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => preset(item.get())}
            className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            {item.label}
          </button>
        ))}
      </div>
      <label className="mt-4 flex flex-col gap-1.5">
        <span className="text-[11.5px] text-faint">提醒时间</span>
        <input
          type="datetime-local"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="lm-field h-8 px-2.5 text-[12.5px] outline-none"
        />
      </label>
      <label className="mt-3 flex flex-col gap-1.5">
        <span className="text-[11.5px] text-faint">备注（可选）</span>
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="比如：回来看这段"
          className="lm-field h-8 px-2.5 text-[12.5px] outline-none placeholder:text-faint"
        />
      </label>
      <div className="mt-3">
        <span className="text-[11.5px] text-faint">重复</span>
        <div className="mt-1.5 grid grid-cols-4 gap-1">
          {(
            [
              ["none", "不重复"],
              ["daily", "每天"],
              ["weekly", "每周"],
              ["monthly", "每月"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRepeat(key)}
              className={`h-7 rounded-[var(--lm-radius-control)] border text-[11.5px] transition-colors ${
                repeat === key
                  ? "border-accent/30 bg-accent-soft text-accent"
                  : "border-line text-muted hover:bg-hover hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

const QUIET_CACHE_KEY = "shiguang:quiet-hours";

function cachedQuietHours() {
  try {
    return parseQuietHours(window.localStorage.getItem(QUIET_CACHE_KEY));
  } catch {
    return parseQuietHours(null);
  }
}

export function NotificationCenter() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(220);
  const [top, setTop] = useState(48);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [messages, setMessages] = useState<CommentNotificationItem[]>([]);
  const [messageUnread, setMessageUnread] = useState(0);
  const [tab, setTab] = useState<"reminders" | "messages">("reminders");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dueSeen = useRef(new Set<string>());

  async function load() {
    const [response, messageResponse, accountResponse] = await Promise.all([
      fetch("/api/notifications"),
      fetch("/api/comment-notifications").catch(() => null),
      fetch("/api/account/notifications", { cache: "no-store" }).catch(
        () => null,
      ),
    ]);
    const data = (await response.json()) as {
      items?: NotificationItem[];
      unread?: number;
    };
    setItems(data.items ?? []);
    setUnread(data.unread ?? 0);
    if (messageResponse?.ok) {
      const messageData = (await messageResponse.json()) as {
        items?: CommentNotificationItem[];
        unread?: number;
      };
      setMessages(messageData.items ?? []);
      setMessageUnread(messageData.unread ?? 0);
    }
    if (accountResponse?.ok) {
      const accountData = (await accountResponse.json().catch(() => ({}))) as {
        quietHours?: unknown;
      };
      if (accountData.quietHours) {
        try {
          window.localStorage.setItem(
            QUIET_CACHE_KEY,
            JSON.stringify(accountData.quietHours),
          );
        } catch {
          /* ignore */
        }
      }
    }
  }

  async function pollDue() {
    const settings = loadSettings();
    if (!settings.notificationsEnabled) return;
    if (settings.reviewEnabled) {
      await fetch("/api/review/due", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          time: settings.reviewTime,
          includeTodos: settings.reviewIncludeTodos,
          includeRandom: settings.reviewIncludeRandom,
        }),
      }).catch(() => undefined);
    }
    const response = await fetch("/api/notifications/due");
    if (!response.ok) return;
    const data = (await response.json()) as { items?: NotificationItem[] };
    const due = data.items ?? [];
    if (due.length > 0) void load();
    if (
      !settings.notificationsEnabled ||
      !settings.desktopNotifications ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    ) {
      return;
    }
    if (isWithinQuietHours(cachedQuietHours())) return;
    for (const item of due) {
      if (dueSeen.current.has(item.id)) continue;
      dueSeen.current.add(item.id);
      const notification = new Notification(item.title, {
        body: item.body || "提醒时间到了",
        tag: item.id,
      });
      notification.onclick = () => {
        window.focus();
        if (item.url === "settings:license") {
          window.dispatchEvent(
            new CustomEvent("shiguang:open-settings", {
              detail: { tab: "license" },
            }),
          );
        } else if (item.url) router.push(item.url);
        else if (item.pageId) router.push(`/p/${item.pageId}`);
      };
    }
  }

  useEffect(() => {
    void load();
    void pollDue();
    const timer = setInterval(() => void pollDue(), 30_000);
    const refresh = () => {
      void load();
      void pollDue();
    };
    window.addEventListener("shiguang:notifications-refresh", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("shiguang:notifications-refresh", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const width = 330;
      setLeft(
        Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      );
      setTop(rect.bottom + 8);
    }
    setOpen((value) => !value);
    if (!open) void load();
  }

  async function act(item: NotificationItem, action: "read" | "snooze") {
    if (action === "snooze") {
      await fetch(`/api/notifications/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "snooze", minutes: 10 }),
      });
    } else {
      await fetch(`/api/notifications/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "read" }),
      });
    }
    await load();
  }

  async function remove(item: NotificationItem) {
    await fetch(`/api/notifications/${item.id}`, { method: "DELETE" });
    await load();
  }

  async function openItem(item: NotificationItem) {
    await act(item, "read");
    if (item.url === "settings:license") {
      setOpen(false);
      window.dispatchEvent(
        new CustomEvent("shiguang:open-settings", {
          detail: { tab: "license" },
        }),
      );
      return;
    }
    if (item.url) {
      setOpen(false);
      router.push(item.url);
      return;
    }
    if (!item.pageId) return;
    setOpen(false);
    router.push(`/p/${item.pageId}`);
  }

  async function openMessage(item: CommentNotificationItem) {
    await fetch(`/api/comment-notifications/${item.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ read: true }),
    }).catch(() => undefined);
    setMessages((prev) =>
      prev.map((entry) =>
        entry.id === item.id
          ? { ...entry, readAt: new Date().toISOString() }
          : entry,
      ),
    );
    setMessageUnread((count) => Math.max(0, count - (item.readAt ? 0 : 1)));
    setOpen(false);
    router.push(`/p/${item.pageId}?comment=${item.commentId}`);
  }

  async function readAllMessages() {
    await fetch("/api/comment-notifications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "read-all" }),
    });
    await load();
  }

  async function readAllReminders() {
    await Promise.all(
      due.filter((item) => !item.readAt).map((item) => act(item, "read")),
    );
    await load();
  }

  const unreadTotal = unread + messageUnread;

  const now = Date.now();
  const upcoming = items
    .filter((item) => new Date(item.dueAt).getTime() > now)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  const due = items
    .filter((item) => new Date(item.dueAt).getTime() <= now)
    .sort((a, b) => new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime());

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        onClick={toggle}
        className="ghost-btn relative h-8 w-8 justify-center p-0"
        aria-label="通知"
        title="通知"
        data-notification-bell="true"
      >
        <Bell size={18} />
        {unreadTotal > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9.5px] font-semibold lm-on-accent">
            {unreadTotal > 9 ? "9+" : unreadTotal}
          </span>
        )}
      </button>

      {open && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="surface fixed z-50 flex max-h-[420px] w-[330px] flex-col overflow-hidden p-0"
            style={{ left, top }}
          >
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <p className="text-[12.5px] font-medium">通知</p>
              <div className="flex items-center gap-1">
                {(tab === "reminders" ? unread : messageUnread) > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void (tab === "reminders"
                        ? readAllReminders()
                        : readAllMessages())
                    }
                    className="h-6 rounded-[var(--lm-radius-control)] px-1.5 text-[11px] text-faint transition-colors hover:bg-hover hover:text-ink"
                  >
                    全部已读
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-[var(--lm-radius-control)] text-faint hover:bg-hover"
                  aria-label="关闭"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
              {(["reminders", "messages"] as const).map((key) => {
                const count = key === "reminders" ? unread : messageUnread;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={cn(
                      "flex h-6 items-center gap-1 rounded-[var(--lm-radius-control)] px-2 text-[11.5px] transition-colors",
                      tab === key
                        ? "bg-accent-soft text-accent"
                        : "text-muted hover:bg-hover hover:text-ink",
                    )}
                  >
                    {key === "reminders" ? "提醒" : "消息"}
                    {count > 0 && (
                      <span className="text-[10px] font-semibold">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-1">
              {tab === "messages" ? (
                <>
                  {messages.length === 0 && (
                    <p className="px-3 py-8 text-center text-[12px] text-faint">
                      还没有评论通知
                    </p>
                  )}
                  {messages.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void openMessage(item)}
                      className={cn(
                        "group mx-1 flex w-[calc(100%-0.5rem)] items-start gap-2 rounded-[var(--lm-radius-control)] px-2 py-2 text-left transition-colors hover:bg-hover",
                        !item.readAt && "bg-accent/5",
                      )}
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-faint">
                        <MessageSquare size={13} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] text-ink">
                          {item.actorName ?? "访客"}
                          {item.kind === "mention"
                            ? " 提到了你"
                            : " 评论了页面"}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-faint">
                          {item.pageTitle || "未命名"} ·{" "}
                          {item.preview || "（空评论）"}
                        </span>
                        <span className="mt-0.5 block text-[10.5px] text-faint">
                          {relativeTime(item.createdAt)}
                        </span>
                      </span>
                      {!item.readAt && (
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      )}
                    </button>
                  ))}
                </>
              ) : (
                <>
                  {items.length === 0 && (
                    <p className="px-3 py-8 text-center text-[12px] text-faint">
                      还没有提醒
                    </p>
                  )}
                  {upcoming.length > 0 && (
                    <p className="px-3 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">
                      待提醒
                    </p>
                  )}
                  {upcoming.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      upcoming
                      onOpen={() => void openItem(item)}
                      onSnooze={() => void act(item, "snooze")}
                      onRemove={() => void remove(item)}
                    />
                  ))}
                  {due.length > 0 && (
                    <p className="px-3 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-[0.08em] text-faint">
                      已提醒
                    </p>
                  )}
                  {due.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      onOpen={() => void openItem(item)}
                      onSnooze={() => void act(item, "snooze")}
                      onRemove={() => void remove(item)}
                    />
                  ))}
                </>
              )}
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

function NotificationRow({
  item,
  upcoming,
  onOpen,
  onSnooze,
  onRemove,
}: {
  item: NotificationItem;
  upcoming?: boolean;
  onOpen: () => void;
  onSnooze: () => void;
  onRemove: () => void;
}) {
  const system = item.url === "settings:license";
  return (
    <div
      className={cn(
        "group mx-1 flex items-start gap-2 rounded-[var(--lm-radius-control)] px-2 py-2 transition-colors hover:bg-hover",
        !item.readAt && !upcoming && "bg-accent/5",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)]",
          system ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-surface text-faint",
        )}
      >
        {system ? <Lock size={13} /> : upcoming ? <Clock size={13} /> : <Bell size={13} />}
      </span>
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 flex-1 text-left"
      >
        <p className="truncate text-[12.5px] text-ink">{item.title}</p>
        <p className="mt-0.5 line-clamp-1 text-[11px] text-faint">
          {item.body || (upcoming ? "到点后会提醒你" : "提醒时间到了")}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-faint">
          {upcoming
            ? formatDateTime(item.dueAt, loadSettings())
            : relativeTime(item.dueAt)}
          {item.repeat !== "none" && (
            <span className="rounded-full bg-accent/10 px-1.5 py-0.5 text-[9.5px] text-accent">
              {item.repeat === "daily"
                ? "每天"
                : item.repeat === "weekly"
                  ? "每周"
                  : "每月"}
            </span>
          )}
        </p>
      </button>
      <div
        className={cn(
          "flex shrink-0 items-center gap-0.5 transition-opacity",
          system ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      >
        {!upcoming && !system && (
          <button
            type="button"
            onClick={onSnooze}
            title="10 分钟后再提醒"
            className="flex h-6 w-6 items-center justify-center rounded-[var(--lm-radius-control)] text-faint hover:bg-hover hover:text-ink"
          >
            <Clock size={13} />
          </button>
        )}
        <button
          type="button"
          onClick={onRemove}
          title={system ? "关闭通知" : "删除提醒"}
          className="flex h-6 w-6 items-center justify-center rounded-[var(--lm-radius-control)] text-faint hover:bg-danger/10 hover:text-danger"
        >
          <Trash size={13} />
        </button>
      </div>
    </div>
  );
}
