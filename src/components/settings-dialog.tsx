"use client";

import { AccountSettings } from "@/components/account-settings";
import { APP_AUTHOR, APP_DESCRIPTION, APP_VERSION } from "@/lib/app-meta";
import { AccountDeletion } from "@/components/account-deletion";
import { AccountSecurity } from "@/components/account-security";
import { UsernameSetting } from "@/components/username-setting";
import { AccentPicker } from "@/components/accent-picker";
import { AccountsPanel } from "@/components/accounts-panel";
import { AISettings } from "@/components/ai-settings";
import { AppIdentitySettings } from "@/components/app-identity-settings";
import { AttachmentsPanel } from "@/components/attachments-panel";
import { MigrationPanel } from "@/components/migration-panel";
import { LegacyStoragePanel } from "@/components/legacy-storage-panel";
import { VersionMaintenance } from "@/components/version-maintenance";
import { AuditPanel } from "@/components/audit-panel";
import { EntitlementSettings } from "@/components/entitlement-settings";
import {
  EmailNotificationSettings,
  QuietHoursSettings,
  SmtpSettings,
} from "@/components/email-notification-settings";
import { BackupPanel } from "@/components/backup-panel";
import { ImportMarkdown } from "@/components/import-markdown";
import { PageCleanup } from "@/components/page-cleanup";
import { PageIcon } from "@/components/page-icon";
import { CoverPicker, IconPicker } from "@/components/page/pickers";
import { PwaSettings } from "@/components/pwa-settings";
import { StorageSettings } from "@/components/storage-settings";
import { SyncPanel } from "@/components/sync-panel";
import { UpdateCheck } from "@/components/update-check";
import { useConfirm } from "@/components/ui/confirm";
import { Select, Toggle } from "@/components/ui/controls";
import { ProBadge } from "@/components/ui/pro-badge";
import {
  Archive,
  ArrowCounterClockwise,
  Bell,
  Check,
  Copy,
  Database,
  History,
  House,
  Info,
  Link2,
  Lock,
  MagnifyingGlass,
  Palette,
  Paperclip,
  SlidersHorizontal,
  Sparkles,
  TextAa,
  Trash,
  Upload,
  User,
  X
} from "@/components/ui/icons";
import { useDialogFocus } from "@/components/ui/use-dialog-focus";
import { WorkspaceSettings } from "@/components/workspace-settings";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Radius } from "@/lib/settings";
import {
  applySettings,
  loadSettings,
  type FontFamily,
  type FontSize,
  type PageWidth,
  type Settings,
  type ThemeMode,
  type UiFont,
} from "@/lib/settings";
import type { Page } from "@/lib/types";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const ACCENT_LABELS: Record<string, string> = {
  blue: "海蓝",
  moss: "苔绿",
  amber: "琥珀",
  rose: "玫瑰",
  violet: "紫罗兰",
  coral: "珊瑚",
  teal: "青碧",
  fuchsia: "洋红",
  orange: "橘橙",
  signature: "松烟",
  celadon: "青瓷",
  plum: "烟紫",
  bronze: "茶金",
};

const RADIUS_OPTIONS = [
  { value: "none", label: "无" },
  { value: "small", label: "小" },
  { value: "medium", label: "中" },
  { value: "large", label: "大" },
];

type Tab =
  | "profile"
  | "app"
  | "prefs"
  | "notifications"
  | "workspace"
  | "editor"
  | "storage"
  | "backup"
  | "attachments"
  | "audit"
  | "trash"
  | "ai"
  | "shares"
  | "license"
  | "about";

const NAV: {
  group: string;
  items: {
    id: Tab;
    label: string;
    icon: React.ReactNode;
    badge?: string;
    pro?: boolean;
    keywords?: string;
    ownerOnly?: boolean;
  }[];
}[] = [
  {
    group: "账号",
    items: [
      { id: "profile", label: "账户", icon: <User size={18} />, keywords: "头像 名称 账号" },
      { id: "app", label: "品牌", icon: <Palette size={18} />, keywords: "logo 名称 简介 应用 拾光" },
      { id: "prefs", label: "偏好", icon: <SlidersHorizontal size={18} />, keywords: "外观 主题 字体 圆角 语言 时区 侧边栏" },
      { id: "notifications", label: "通知", icon: <Bell size={18} />, keywords: "提醒 桌面通知 通知中心" },
    ],
  },
  {
    group: "工作空间",
    items: [
      { id: "workspace", label: "通用", icon: <House size={18} />, keywords: "工作空间 名称 图标 简介" },
      { id: "editor", label: "编辑器", icon: <TextAa size={18} />, keywords: "字号 字体 宽度 代码 拼写" },
    ],
  },
  {
    group: "数据",
    items: [
      { id: "storage", label: "存储", icon: <Database size={18} />, keywords: "本地 S3 图库 上传" },
      {
        id: "backup",
        label: "备份与迁移",
        icon: <Archive size={18} />,
        keywords: "快照 备份 恢复 同步 历史版本 导入 导出 ZIP markdown 迁移 数据文件 PRO",
        pro: true,
      },
      { id: "attachments", label: "附件", icon: <Paperclip size={18} />, keywords: "文件 图片 视频 音频 附件管理" },
      { id: "trash", label: "页面回收", icon: <Trash size={18} />, keywords: "清理 空白页面 删除 恢复 回收站" },
      {
        id: "audit",
        label: "审计",
        icon: <History size={18} />,
        keywords: "操作记录 审计 清空 导出 分页 管理员 PRO",
        pro: true,
        ownerOnly: true,
      },
    ],
  },
  {
    group: "功能",
    items: [
      { id: "ai", label: "AI", icon: <Sparkles size={18} />, keywords: "模型 接口 key 回顾 总结 openai PRO", pro: true },
      { id: "shares", label: "分享", icon: <Link2 size={18} />, keywords: "链接 有效期 密钥 权限" },
    ],
  },
  {
    group: "关于",
    items: [
      {
        id: "license",
        label: "许可证",
        icon: <Lock size={18} />,
        keywords: "授权 激活 试用 Pro Team 席位 实例 ID",
      },
      { id: "about", label: "关于拾光", icon: <Info size={18} /> },
    ],
  },
];
export function SettingsDialog({
  open,
  onClose,
  dbPath,
  initialTab,
}: {
  open: boolean;
  onClose: () => void;
  dbPath: string;
  initialTab?: Tab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("prefs");
  useEffect(() => {
    if (open && initialTab) setTab(initialTab);
  }, [open, initialTab]);
  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [copied, setCopied] = useState(false);
  const [trash, setTrash] = useState<Page[] | null>(null);
  const [bgUploading, setBgUploading] = useState(false);
  const [bgError, setBgError] = useState<string | null>(null);
  const [bgPickerOpen, setBgPickerOpen] = useState(false);
  const [lockedPages, setLockedPages] = useState<Page[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, panelRef, onClose);

  const [avatarOpen, setAvatarOpen] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [shares, setShares] = useState<
    | Array<{
        token: string;
        role: string;
        permission: string;
        expiresAt: string | null;
        hasKey: number;
        createdAt: string;
        pageId: string;
        title: string;
        icon: string | null;
        archivedAt: string | null;
      }>
    | null
  >(null);

  useEffect(() => {
    if (!open) return;
    setSettings(loadSettings());
    setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    fetch("/api/auth")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { role?: string } | null) => setRole(data?.role ?? null))
      .catch(() => setRole(null));
  }, [open]);

  useEffect(() => {
    if (open && tab === "trash") void loadTrash();
  }, [open, tab]);

  useEffect(() => {
    if (!open || tab !== "profile") return;
    void fetch("/api/pages")
      .then((response) => response.json())
      .then((data: { pages?: Page[] }) => {
        setLockedPages((data.pages ?? []).filter((page) => page.locked));
      })
      .catch(() => setLockedPages([]));
  }, [open, tab]);

  const accessibleNav = useMemo(
    () =>
      NAV.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => !item.ownerOnly || role === "owner",
        ),
      })).filter((group) => group.items.length > 0),
    [role],
  );

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accessibleNav.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !q ||
          item.label.toLowerCase().includes(q) ||
          item.keywords?.toLowerCase().includes(q) ||
          group.group.toLowerCase().includes(q),
      ),
    })).filter((group) => group.items.length > 0);
  }, [accessibleNav, query]);

  if (!open) return null;

  function update(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    applySettings(next);
  }

  async function loadShares() {
    const response = await fetch("/api/shares");
    const data = (await response.json()) as { shares?: typeof shares };
    setShares(data.shares ?? []);
  }

  async function revokeShare(token: string) {
    await fetch(`/api/shares?token=${encodeURIComponent(token)}`, {
      method: "DELETE",
    });
    void loadShares();
  }

  async function uploadBackground(file: File) {
    setBgUploading(true);
    setBgError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        throw new Error(data.error ?? "上传失败");
      }
      update({
        backgroundUrl: data.url,
        backgroundType: file.type.startsWith("video/") ? "video" : "image",
      });
    } catch (cause) {
      setBgError((cause as Error).message);
    } finally {
      setBgUploading(false);
    }
  }

  async function loadTrash() {
    const res = await fetch("/api/pages?archived=1");
    const data = (await res.json()) as { pages: Page[] };
    setTrash(data.pages);
  }

  async function restore(pageId: string) {
    await fetch(`/api/pages/${pageId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ archived: false }),
    });
    await loadTrash();
  }

  async function emptyTrash() {
    const count = trash?.length ?? 0;
    if (count === 0) return;
    const ok = await confirm({
      title: "清空回收站",
      description: `回收站里的 ${count} 个页面会被永久删除，无法恢复。仍有未删除子页的页面会保留。`,
      confirmLabel: "清空回收站",
      danger: true,
    });
    if (!ok) return;
    await fetch("/api/pages/trash", { method: "DELETE" });
    await loadTrash();
    router.refresh();
  }

  async function purge(page: Page) {
    const ok = await confirm({
      title: "彻底删除页面",
      description: `「${page.title.trim() || "未命名"}」及其子页面会被永久删除，无法恢复。`,
      confirmLabel: "彻底删除",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/pages/${page.id}`, { method: "DELETE" });
    await loadTrash();
  }

  const titles: Record<Tab, { title: string; subtitle: string }> = {
    profile: { title: "账户", subtitle: "头像与显示名称" },
    app: { title: "品牌", subtitle: "应用 Logo、名称与简介" },
    prefs: { title: "偏好", subtitle: "选择你喜欢的时光外观和行为" },
    notifications: { title: "通知", subtitle: "提醒与消息" },
    editor: { title: "编辑器", subtitle: "调整正文的排版方式" },
    workspace: { title: "工作空间", subtitle: "名称、图标与简介" },

    storage: { title: "存储", subtitle: "本地与 S3 存储、图库" },
    backup: { title: "备份与迁移", subtitle: "快照、恢复、同步与整包迁移" },
    attachments: { title: "附件", subtitle: "所有已上传的文件" },
    ai: { title: "AI", subtitle: "模型、接口与回顾总结" },
    shares: { title: "分享", subtitle: "链接、有效期与访问密钥" },
    license: { title: "许可证", subtitle: "试用状态、实例 ID 与 Pro 功能激活" },
    trash: { title: "页面回收", subtitle: "清理空白页面、恢复已删除页面" },
    audit: { title: "审计", subtitle: "页面、成员与备份操作记录，仅管理员可见" },
    about: { title: "关于拾光", subtitle: "版本、技术栈与快捷键" },
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="settings-dialog surface relative flex h-[760px] max-h-[calc(100vh-40px)] w-full max-w-[940px] animate-in overflow-hidden outline-none"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="设置"
      >
        <aside className="hidden w-[240px] shrink-0 flex-col border-r border-line bg-surface md:flex">
          <div className="px-3 pt-3">
            <div className="lm-field-wrap flex h-8 items-center gap-2 rounded-md px-2.5">
              <MagnifyingGlass size={13} className="text-faint" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索设置"
                autoFocus
                className="h-full w-full bg-transparent text-[13px] outline-none placeholder:text-faint"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTab("profile")}
            className={cn(
              "mx-1 mt-2 flex w-[calc(100%-8px)] items-center gap-2 rounded-md px-2 py-2 text-left transition-colors",
              tab === "profile" ? "bg-hover" : "hover:bg-hover",
            )}
          >
            <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[#E8E8E6] text-[11px] font-semibold text-[#5F5E5B] dark:bg-[#3a3a38] dark:text-[#c9c9c6]">
              {settings.accountAvatar ? (
                <PageIcon icon={settings.accountAvatar} size={28} />
              ) : (
                (settings.accountName || "本").slice(0, 1)
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">
                {settings.accountName || "本地账户"}
              </span>
              <span className="block truncate text-[11px] text-faint">
                本地优先 · 仅自己使用
              </span>
            </span>
          </button>

          <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {groups.map((group) => (
              <div key={group.group}>
                <p className="px-2 pb-1 pt-1.5 text-[11.5px] font-medium text-faint">
                  {group.group}
                </p>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    className={cn(
                      "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] transition-colors",
                      tab === item.id
                        ? "bg-active font-medium text-ink"
                        : "text-muted hover:bg-hover hover:text-ink",
                    )}
                  >
                    <span className={tab === item.id ? "text-ink" : "text-faint"}>{item.icon}</span>
                    <span className="flex-1">{item.label}</span>
                    {item.badge && (
                      <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] text-faint">
                        {item.badge}
                      </span>
                    )}
                    {item.pro && <ProBadge />}
                  </button>
                ))}
              </div>
            ))}
            {groups.length === 0 && (
              <p className="px-2 py-3 text-[12px] text-faint">没有匹配项</p>
            )}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-12 shrink-0 items-center border-b border-line px-3 pr-12 md:hidden">
            <Select
              value={tab}
              fullWidth
              ariaLabel="设置分类"
              options={accessibleNav.flatMap((group) =>
                group.items.map((item) => ({
                  value: item.id,
                  label: `${group.group} · ${item.label}`,
                })),
              )}
              onChange={(value) => setTab(value as Tab)}
            />
          </div>
          <button
            onClick={onClose}
            className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-md text-faint transition-colors hover:bg-hover hover:text-ink md:right-3 md:top-3"
            aria-label="关闭设置"
          >
            <X size={17} />
          </button>
          <div className="px-10 pt-8">
            <h1 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
              {titles[tab].title}
              {tab === "audit" && <ProBadge />}
            </h1>
            <p className="mt-1 text-[13px] text-muted">
              {titles[tab].subtitle}
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-10 pb-12 pt-7">
            {tab === "profile" && (
              <>
              <Section title="个人资料">
                <div className="flex items-center gap-4 pt-5">
                  <button
                    type="button"
                    onClick={() => setAvatarOpen(true)}
                    className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-line bg-surface text-[24px] text-muted transition-colors hover:border-line-strong"
                    title="更换头像"
                  >
                    {settings.accountAvatar ? (
                      <PageIcon icon={settings.accountAvatar} size={56} />
                    ) : (
                      (settings.accountName || "本").slice(0, 1)
                    )}
                  </button>
                  <div>
                    <p className="text-[13.5px] font-medium text-ink">头像</p>
                    <p className="mt-0.5 text-[12px] text-faint">
                      点击更换，支持 emoji、线性图标与上传图片
                    </p>
                  </div>
                </div>
                <div className="mt-5 border-t border-line pt-4">
                  <UsernameSetting />
                  <Row label="显示名称" desc="只影响本机显示，不用于登录">
                    <input
                      value={settings.accountName}
                      onChange={(event) =>
                        update({ accountName: event.target.value })
                      }
                      className="lm-field h-8 w-[200px] px-2.5 text-[13px] outline-none"
                    />
                  </Row>
                </div>
                <p className="pt-4 text-[11.5px] leading-relaxed text-faint">
                  当前为单账号模式。开启访问密钥后，其他人需要密钥才能打开这个实例。
                </p>
              </Section>
              <Section title="账号安全">
                <AccountSecurity />
              </Section>
              <Section title="登录设备">
                <AccountSettings />
              </Section>
              {role === "owner" && (
                <Section title="登录账号">
                  <p className="pt-4 text-[12px] leading-relaxed text-faint">
                    为协作成员创建登录账号，再到工作空间成员里绑定角色。
                  </p>
                  <AccountsPanel />
                </Section>
              )}
              <Section title="页面锁">
                <div className="pt-3">
                  {lockedPages.length === 0 ? (
                    <p className="py-3 text-[12px] text-faint">
                      还没有锁定的页面。在页面「更多」中选择「锁定页面」即可。
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {lockedPages.map((page) => (
                        <Link
                          key={page.id}
                          href={`/p/${page.id}`}
                          onClick={onClose}
                          className="flex items-center gap-2.5 rounded-[var(--lm-radius-control)] border border-line px-3 py-2.5 transition-colors hover:bg-hover"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                            <PageIcon icon={page.icon} size={18} />
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">
                            {page.title.trim() || "未命名"}
                          </span>
                          <Lock size={13} className="shrink-0 text-muted" />
                        </Link>
                      ))}
                    </div>
                  )}
                  <p className="mt-3 text-[11px] leading-relaxed text-faint">
                    忘记密码时，可在锁屏页使用设置页面锁时生成的恢复码。
                  </p>
                </div>
              </Section>
              </>
            )}
            {tab === "app" && <AppIdentitySettings />}

            {tab === "prefs" && (
              <>
                <Section title="外观">
                  <Row label="主题" desc="在此设备上选择时光的外观">
                    <Select
                      value={settings.theme}
                      width={132}
                      options={[
                        { value: "system", label: "使用系统设置" },
                        { value: "light", label: "浅色" },
                        { value: "dark", label: "深色" },
                      ]}
                      onChange={(value) =>
                        update({ theme: value as ThemeMode })
                      }
                    />
                  </Row>
                  <Row label="背景" desc="图片、视频或渐变，作为整个应用的底图">
                    <Select
                      value={settings.backgroundType}
                      width={132}
                      options={[
                        { value: "none", label: "无" },
                        { value: "image", label: "背景图片" },
                        { value: "video", label: "背景视频" },
                        { value: "gradient", label: "渐变" },
                      ]}
                      onChange={(value) =>
                        update({
                          backgroundType: value as Settings["backgroundType"],
                        })
                      }
                    />
                  </Row>
                  {settings.backgroundType === "image" && (
                    <Row
                      label="背景图片"
                      desc="使用与封面相同的图片选择器：图库、上传或链接"
                    >
                      <div className="flex items-center gap-2">
                        {settings.backgroundUrl && (
                          <img
                            src={settings.backgroundUrl}
                            alt=""
                            className="h-9 w-16 rounded-[var(--lm-radius-control)] border border-line object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setBgPickerOpen(true)}
                          className="lm-btn-secondary transition-colors"
                        >
                          选择图片
                        </button>
                        {settings.backgroundUrl && (
                          <button
                            type="button"
                            onClick={() => update({ backgroundUrl: "" })}
                            aria-label="清除背景图片"
                            className="flex h-8 w-8 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </Row>
                  )}
                  {settings.backgroundType === "video" && (
                    <Row
                      label="背景视频"
                      desc="上传视频，或填写已有视频地址"
                    >
                      <div className="flex w-[320px] flex-col gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            value={settings.backgroundUrl}
                            onChange={(event) =>
                              update({ backgroundUrl: event.target.value })
                            }
                            placeholder="https://… 或 /api/files/…"
                            className="lm-field h-8 min-w-0 flex-1 px-2 text-[12px] outline-none placeholder:text-faint"
                          />
                          <label className="lm-btn-secondary flex shrink-0 cursor-pointer items-center gap-1 transition-colors">
                            <Upload size={12} />
                            {bgUploading ? "上传中…" : "上传"}
                            <input
                              type="file"
                              accept="video/*"
                              className="hidden"
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                event.target.value = "";
                                if (file) void uploadBackground(file);
                              }}
                            />
                          </label>
                          {settings.backgroundUrl && (
                            <button
                              type="button"
                              onClick={() => update({ backgroundUrl: "" })}
                              aria-label="清除背景视频"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                        {bgError && (
                          <span className="text-[11px] text-danger">
                            {bgError}
                          </span>
                        )}
                      </div>
                    </Row>
                  )}
                  {settings.backgroundType === "gradient" && (
                    <Row label="渐变" desc="起止颜色与方向">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={settings.backgroundFrom}
                          onChange={(event) =>
                            update({ backgroundFrom: event.target.value })
                          }
                          title="起始颜色"
                          className="h-8 w-9 cursor-pointer rounded-[var(--lm-radius-control)] border border-line bg-transparent p-0.5"
                        />
                        <span className="text-[11px] text-faint">至</span>
                        <input
                          type="color"
                          value={settings.backgroundTo}
                          onChange={(event) =>
                            update({ backgroundTo: event.target.value })
                          }
                          title="结束颜色"
                          className="h-8 w-9 cursor-pointer rounded-[var(--lm-radius-control)] border border-line bg-transparent p-0.5"
                        />
                        <input
                          type="number"
                          min={0}
                          max={360}
                          value={settings.backgroundAngle}
                          onChange={(event) =>
                            update({
                              backgroundAngle: Math.max(
                                0,
                                Math.min(360, Number(event.target.value) || 0),
                              ),
                            })
                          }
                          className="lm-field h-8 w-16 px-2 text-[12px] outline-none"
                          aria-label="渐变角度"
                        />
                        <span className="text-[11px] text-faint">°</span>
                      </div>
                    </Row>
                  )}
                  {settings.backgroundType !== "none" && (
                    <>
                      <Row label="背景透明度" desc="数值越低越接近纸面底色">
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={settings.backgroundOpacity}
                            onChange={(event) =>
                              update({
                                backgroundOpacity: Number(event.target.value),
                              })
                            }
                            className="lm-range w-[160px]"
                          />
                          <span className="w-9 text-right text-[11px] tabular-nums text-faint">
                            {settings.backgroundOpacity}%
                          </span>
                        </div>
                      </Row>
                      <Row label="背景模糊" desc="柔化照片或视频的细节">
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={30}
                            value={settings.backgroundBlur}
                            onChange={(event) =>
                              update({
                                backgroundBlur: Number(event.target.value),
                              })
                            }
                            className="lm-range w-[160px]"
                          />
                          <span className="w-9 text-right text-[11px] tabular-nums text-faint">
                            {settings.backgroundBlur}px
                          </span>
                        </div>
                      </Row>
                    </>
                  )}
                  <Row label="强调色" desc="按钮、链接与选中态使用的颜色">
                    <AccentPicker settings={settings} update={update} />
                  </Row>
                  <Row label="纸面" desc="整体背景的冷暖气质">
                    <Select
                      value={settings.paper}
                      width={132}
                      options={[
                        { value: "rice", label: "宣纸", icon: <Sparkles size={12} /> },
                        { value: "dawn", label: "晨雾", icon: <Sparkles size={12} /> },
                        { value: "cedar", label: "雪松", icon: <Sparkles size={12} /> },
                        { value: "dusk", label: "暮山", icon: <Sparkles size={12} /> },
                        { value: "default", label: "纸白" },
                        { value: "warm", label: "米白" },
                        { value: "cool", label: "雾灰" },
                        { value: "sage", label: "浅苔" },
                        { value: "blush", label: "淡粉" },
                        { value: "mist", label: "青雾" },
                        { value: "lavender", label: "薰衣草" },
                        { value: "sky", label: "晴空" },
                        { value: "peach", label: "蜜桃" },
                        { value: "olive", label: "橄榄" },
                      ]}
                      onChange={(value) =>
                        update({ paper: value as Settings["paper"] })
                      }
                    />
                  </Row>
                  <Row label="界面字体" desc="界面文字使用的字体组合">
                    <Select
                      value={settings.uiFont}
                      width={168}
                      options={[
                        { value: "lumen", label: "Inter + 思源黑体" },
                        { value: "system", label: "系统默认" },
                      ]}
                      onChange={(value) =>
                        update({ uiFont: value as UiFont })
                      }
                    />
                  </Row>
                  <Row label="控件圆角" desc="按钮、输入框与下拉框">
                    <Select
                      value={settings.radiusControl}
                      width={110}
                      options={RADIUS_OPTIONS}
                      onChange={(value) =>
                        update({ radiusControl: value as Radius })
                      }
                    />
                  </Row>
                  <Row label="卡片圆角" desc="提示块、代码块、图片与面板">
                    <Select
                      value={settings.radiusCard}
                      width={110}
                      options={RADIUS_OPTIONS}
                      onChange={(value) =>
                        update({ radiusCard: value as Radius })
                      }
                    />
                  </Row>
                  <Row label="菜单圆角" desc="下拉菜单、浮层与斜杠菜单">
                    <Select
                      value={settings.radiusPopover}
                      width={110}
                      options={RADIUS_OPTIONS}
                      onChange={(value) =>
                        update({ radiusPopover: value as Radius })
                      }
                    />
                  </Row>
                  <Row label="弹窗圆角" desc="对话框与设置窗口">
                    <Select
                      value={settings.radiusModal}
                      width={110}
                      options={RADIUS_OPTIONS}
                      onChange={(value) =>
                        update({ radiusModal: value as Radius })
                      }
                    />
                  </Row>
                  <Row label="页面图标" desc="侧边栏与列表里显示彩色 emoji，还是统一为单色线框">
                    <Select
                      value={settings.pageIcons}
                      width={132}
                      options={[
                        { value: "emoji", label: "彩色 emoji" },
                        { value: "mono", label: "单色线框" },
                      ]}
                      onChange={(value) =>
                        update({ pageIcons: value as Settings["pageIcons"] })
                      }
                    />
                  </Row>
                  <Row label="高对比度" desc="加深文字与边框，提升可读性">
                    <Toggle
                      label="高对比度"
                      checked={settings.contrast}
                      onChange={(contrast) => update({ contrast })}
                    />
                  </Row>
                  <Row label="紧凑模式" desc="缩小侧边栏与列表的行高，一屏看到更多">
                    <Select
                      value={settings.density}
                      width={110}
                      options={[
                        { value: "comfortable", label: "宽松" },
                        { value: "compact", label: "紧凑" },
                      ]}
                      onChange={(value) =>
                        update({
                          density: value as Settings["density"],
                        })
                      }
                    />
                  </Row>
                </Section>

                <Section title="输入选项">
                  <Row
                    label="使用 Enter 键开始新的一行"
                    desc="关闭时 Enter 直接发送，Shift+Enter 换行；开启后 Enter 换行，⌘/Ctrl+Enter 发送。"
                  >
                    <Toggle
                      label="使用 Enter 键开始新的一行"
                      checked={settings.enterNewline}
                      onChange={(enterNewline) => update({ enterNewline })}
                    />
                  </Row>
                </Section>

                <Section title="语言与时间">
                  <Row label="语言" desc="影响日期、数字的显示语言">
                    <Select
                      value={settings.language}
                      width={132}
                      options={[
                        { value: "zh", label: "简体中文" },
                        { value: "en", label: "English" },
                      ]}
                      onChange={(value) =>
                        update({ language: value as Settings["language"] })
                      }
                    />
                  </Row>
                  <Row label="数字格式" desc="统计数字是否使用千位分隔">
                    <Select
                      value={settings.numberFormat}
                      width={150}
                      options={[
                        { value: "grouped", label: "默认（1,234）" },
                        { value: "plain", label: "无分隔（1234）" },
                      ]}
                      onChange={(value) =>
                        update({ numberFormat: value as Settings["numberFormat"] })
                      }
                    />
                  </Row>
                  <Row label="每周开始于周一" desc="影响周相关日期与日历的起算方式">
                    <Toggle
                      label="每周开始于周一"
                      checked={settings.weekStartsMonday}
                      onChange={(weekStartsMonday) => update({ weekStartsMonday })}
                    />
                  </Row>
                  <Row label="日期格式" desc="设置菜单、回收站等地点的默认格式">
                    <Select
                      value={settings.dateFormat}
                      width={132}
                      options={[
                        { value: "full", label: "完整日期" },
                        { value: "relative", label: "相对时间" },
                        { value: "iso", label: "ISO" },
                      ]}
                      onChange={(value) =>
                        update({ dateFormat: value as Settings["dateFormat"] })
                      }
                    />
                  </Row>
                  <Row label="使用你的位置自动设置时区" desc="按系统时区显示日期与时间">
                    <Toggle
                      label="自动设置时区"
                      checked={settings.autoTimezone}
                      onChange={(autoTimezone) => update({ autoTimezone })}
                    />
                  </Row>
                  <Row label="时区" desc="关闭自动时区后生效">
                    <Select
                      value={settings.timezone}
                      width={210}
                      options={[
                        { value: "Asia/Shanghai", label: "(GMT+8:00) 上海" },
                        { value: "Asia/Tokyo", label: "(GMT+9:00) 东京" },
                        { value: "Asia/Singapore", label: "(GMT+8:00) 新加坡" },
                        { value: "Europe/London", label: "(GMT+0:00) 伦敦" },
                        { value: "Europe/Berlin", label: "(GMT+1:00) 柏林" },
                        { value: "America/New_York", label: "(GMT-5:00) 纽约" },
                        { value: "UTC", label: "(GMT+0:00) UTC" },
                      ]}
                      onChange={(timezone) => update({ timezone })}
                    />
                  </Row>
                </Section>
                <Section title="侧边栏">
                  <Row
                    label="显示 Logo 与名称"
                    desc="在首页显示应用 Logo、名称与简介"
                  >
                    <Toggle
                      label="显示 Logo 与名称"
                      checked={settings.showBrand}
                      onChange={(showBrand) => update({ showBrand })}
                    />
                  </Row>
                  <Row label="收藏分组" desc="在侧边栏显示收藏的页面">
                    <Toggle
                      label="收藏分组"
                      checked={settings.showFavorites}
                      onChange={(showFavorites) => update({ showFavorites })}
                    />
                  </Row>
                  <Row label="今日笔记" desc="在侧边栏显示今日笔记入口">
                    <Toggle
                      label="今日笔记"
                      checked={settings.showDaily}
                      onChange={(showDaily) => update({ showDaily })}
                    />
                  </Row>
                  <Row label="待办" desc="在侧边栏显示待办入口">
                    <Toggle
                      label="待办"
                      checked={settings.showTasks}
                      onChange={(showTasks) => update({ showTasks })}
                    />
                  </Row>
                  <Row label="收集箱" desc="在侧边栏显示收集箱入口">
                    <Toggle
                      label="收集箱"
                      checked={settings.showInbox}
                      onChange={(showInbox) => update({ showInbox })}
                    />
                  </Row>
                  <Row label="知识图谱" desc="在侧边栏显示知识图谱入口">
                    <Toggle
                      label="知识图谱"
                      checked={settings.showGraph}
                      onChange={(showGraph) => update({ showGraph })}
                    />
                  </Row>
                  <Row label="模板市场" desc="在侧边栏显示模板市场入口">
                    <Toggle
                      label="模板市场"
                      checked={settings.showMarket}
                      onChange={(showMarket) => update({ showMarket })}
                    />
                  </Row>
                </Section>
              </>
            )}

            {tab === "editor" && (
              <>
                <Section title="文字">
                  <Row label="正文字号" desc="只影响正文，不影响侧边栏">
                    <Select
                      value={settings.fontSize}
                      width={110}
                      options={[
                        { value: "small", label: "小" },
                        { value: "medium", label: "中" },
                        { value: "large", label: "大" },
                      ]}
                      onChange={(value) =>
                        update({ fontSize: value as FontSize })
                      }
                    />
                  </Row>
                  <Row label="正文字体" desc="默认 Inter，适合界面与长文阅读">
                    <Select
                      value={settings.font}
                      width={132}
                      options={[
                        { value: "sans", label: "无衬线（Inter）" },
                        { value: "serif", label: "思源宋体" },
                        { value: "wenkai", label: "霞鹜文楷" },
                      ]}
                      onChange={(value) =>
                        update({ font: value as FontFamily })
                      }
                    />
                  </Row>
                </Section>

                <Section title="布局">
                  <Row label="页面宽度" desc="宽屏阅读，或收窄以便聚焦写作">
                    <Select
                      value={settings.pageWidth}
                      width={110}
                      options={[
                        { value: "narrow", label: "窄" },
                        { value: "standard", label: "标准" },
                        { value: "wide", label: "宽" },
                      ]}
                      onChange={(value) =>
                        update({ pageWidth: value as PageWidth })
                      }
                    />
                  </Row>
                  <Row label="显示字数" desc="在顶栏显示当前页面的字数">
                    <Toggle
                      label="显示字数"
                      checked={settings.showStats}
                      onChange={(showStats) => update({ showStats })}
                    />
                  </Row>
                </Section>

                <Section title="代码">
                  <Row
                    label="代码高亮"
                    desc="为代码块着色；超长代码块会自动退回纯文本"
                  >
                    <Toggle
                      label="代码高亮"
                      checked={settings.codeHighlight}
                      onChange={(codeHighlight) => update({ codeHighlight })}
                    />
                  </Row>
                </Section>

                <Section title="输入">
                  <Row label="拼写检查" desc="由浏览器检查拼写，可能出现红色波浪线">
                    <Toggle
                      label="拼写检查"
                      checked={settings.spellcheck}
                      onChange={(spellcheck) => update({ spellcheck })}
                    />
                  </Row>
                </Section>
              </>
            )}


            {tab === "workspace" && <WorkspaceSettings />}

            {tab === "backup" && (
              <>
<Section title="数据文件">
                  <Row label="文件位置" desc="复制这个文件即可完整备份">
                    <div className="flex items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line bg-surface px-2 py-1">
                      <code className="max-w-[260px] truncate text-[11.5px] text-muted">
                        {dbPath}
                      </code>
                      <button
                        className="flex h-6 w-6 items-center justify-center rounded text-faint transition-colors hover:bg-hover hover:text-ink"
                        onClick={async () => {
                          await navigator.clipboard.writeText(dbPath);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        }}
                        title="复制路径"
                      >
                        {copied ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </Row>
                </Section>
<Section title="备份与恢复">
                  <BackupPanel />
                </Section>
                <Section title="同步" pro>
                  <SyncPanel />
                </Section>
                <Section title="历史版本">
                  <VersionMaintenance />
                </Section>
                {role === "owner" && (
                  <Section title="旧数据迁移">
                    <LegacyStoragePanel />
                  </Section>
                )}
              <Section title="导入">
                  <Row
                    label="Markdown / HTML 文件"
                    desc="支持 .md / .markdown / .txt / .html，Notion 导出单文件可直接导入"
                  >
                    <ImportMarkdown onDone={onClose} />
                  </Row>
                </Section>
                <Section title="整包迁移">
                  <MigrationPanel />
                </Section>
</>
            )}

            {tab === "storage" && (
              <Section title="存储与图库">
                <StorageSettings />
              </Section>
            )}

            {tab === "audit" && role === "owner" && <AuditPanel />}

            {tab === "attachments" && <AttachmentsPanel />}

            {tab === "notifications" && (
              <>
                <Section title="通知方式">
                  <Row
                    label="桌面通知"
                    desc="应用打开时，用系统通知提醒；需要浏览器授权"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-faint">
                        {typeof Notification === "undefined"
                          ? "当前浏览器不支持"
                          : Notification.permission === "granted"
                            ? "已授权"
                            : Notification.permission === "denied"
                              ? "已被浏览器拒绝"
                              : "未授权"}
                      </span>
                      <Toggle
                        label="桌面通知"
                        checked={settings.desktopNotifications}
                        onChange={async (desktopNotifications) => {
                          const permission = () =>
                            typeof Notification === "undefined"
                              ? "unsupported"
                              : (Notification as unknown as { permission: string })
                                  .permission;
                          if (desktopNotifications && permission() === "default") {
                            await Notification.requestPermission();
                          }
                          update({
                            desktopNotifications:
                              desktopNotifications && permission() === "granted",
                          });
                        }}
                      />
                    </div>
                  </Row>
                  <EmailNotificationSettings />
                </Section>
                {role === "owner" && (
                  <Section title="邮件服务（管理员）">
                    <SmtpSettings />
                  </Section>
                )}
                <Section title="免打扰">
                  <QuietHoursSettings />
                </Section>
                <Section title="提醒">
                  <Row
                    label="启用提醒"
                    desc="页面提醒到点后出现在右上角通知中心"
                  >
                    <Toggle
                      label="启用提醒"
                      checked={settings.notificationsEnabled}
                      onChange={(notificationsEnabled) =>
                        update({ notificationsEnabled })
                      }
                    />
                  </Row>
                </Section>
                <Section title="每日回顾">
                  <Row
                    label="每日回顾"
                    desc="到点生成一条回顾通知，点开查看今天的内容"
                  >
                    <Toggle
                      label="每日回顾"
                      checked={settings.reviewEnabled}
                      onChange={(reviewEnabled) => update({ reviewEnabled })}
                    />
                  </Row>
                  <Row label="回顾时间" desc="应用打开时检查，不会后台定时推送">
                    <input
                      type="time"
                      value={settings.reviewTime}
                      onChange={(event) =>
                        update({ reviewTime: event.target.value || "21:00" })
                      }
                      className="lm-field h-8 px-2 text-[12.5px] outline-none"
                    />
                  </Row>
                  <Row label="包含未完成待办">
                    <Toggle
                      label="包含未完成待办"
                      checked={settings.reviewIncludeTodos}
                      onChange={(reviewIncludeTodos) =>
                        update({ reviewIncludeTodos })
                      }
                    />
                  </Row>
                  <Row label="包含回顾一页">
                    <Toggle
                      label="包含回顾一页"
                      checked={settings.reviewIncludeRandom}
                      onChange={(reviewIncludeRandom) =>
                        update({ reviewIncludeRandom })
                      }
                    />
                  </Row>
                  <Row label="今天的回顾" desc="手动打开，不受提醒时间限制">
                    <Link
                      href="/review"
                      className="lm-btn-secondary inline-flex items-center transition-colors"
                    >
                      打开回顾
                    </Link>
                  </Row>
                </Section>
                <Section title="测试">
                  <Row
                    label="发送测试通知"
                    desc="立即生成一条通知，用来检查铃铛和桌面提醒"
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/notifications", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ test: true }),
                        });
                        setTestSent(true);
                        window.dispatchEvent(
                          new Event("shiguang:notifications-refresh"),
                        );
                        setTimeout(() => setTestSent(false), 2000);
                      }}
                      className="lm-btn-secondary transition-colors"
                    >
                      {testSent ? "已发送" : "发送测试"}
                    </button>
                  </Row>
                </Section>
                <p className="pt-3 text-[11px] leading-relaxed text-faint">
                  提醒只在应用打开时触发；关闭页面后不会推送，也不会上传任何内容。
                </p>
              </>
            )}

            {tab === "ai" && (
              <>
                <Section title="模型配置">
                  <AISettings />
                </Section>
                <p className="flex items-center gap-1.5 pt-1 text-[11px] leading-relaxed text-faint">
                  <ProBadge />
                  <span>AI 深度问答与回顾需要 Pro 许可证；模型配置与测试不受限制。</span>
                </p>
              </>
            )}
            {tab === "shares" && (
<Section title="分享链接">
                  <Row
                    label="已分享的页面"
                    desc="任何拿到链接的人都可以只读查看，可随时撤销"
                  >
                    <button
                      onClick={loadShares}
                      className="inline-flex h-[30px] items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
                    >
                      <Copy size={13} />
                      {shares === null ? "查看" : "刷新"}
                    </button>
                  </Row>

                  {shares && (
                    <div className="mt-2 overflow-hidden rounded-md border border-line">
                      {shares.length === 0 && (
                        <p className="px-3 py-6 text-center text-[12.5px] text-faint">
                          还没有分享的页面
                        </p>
                      )}
                      {shares.map((share) => (
                        <div
                          key={share.token}
                          className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[var(--lm-radius-control)] bg-surface text-[13px]">
                            {share.icon ?? "📄"}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12.5px] text-ink">
                              {share.title.trim() || "未命名"}
                            </p>
                            <p className="truncate text-[11px] text-faint">
                              {share.permission === "commenter" ? "可评论" : "只读"}
                              {" · "}
                              {share.expiresAt
                                ? `至 ${formatDate(share.expiresAt, loadSettings())}`
                                : "永久"}
                              {share.hasKey ? " · 密钥" : ""}
                              {" · "}
                              {formatDateTime(share.createdAt, loadSettings())}
                            </p>
                          </div>
                          <button
                            onClick={() => {
                              void navigator.clipboard.writeText(
                                `${window.location.origin}/s/${share.token}`,
                              );
                            }}
                            className="rounded-[var(--lm-radius-control)] px-2 py-1 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
                          >
                            复制链接
                          </button>
                          <button
                            onClick={() => void revokeShare(share.token)}
                            className="rounded-[var(--lm-radius-control)] px-2 py-1 text-[12px] text-danger transition-colors hover:bg-danger/10"
                          >
                            撤销
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
            )}

            {tab === "trash" && (
              <>
                <Section title="空白页面清理">
                  <PageCleanup onArchived={loadTrash} />
                </Section>

                <Section title="已删除页面">
                  <Row
                    label="回收站"
                    desc="删除的页面会先放进回收站，可随时恢复；超过 30 天自动清理"
                  >
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void emptyTrash()}
                        disabled={!trash || trash.length === 0}
                        className="inline-flex h-[30px] items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-danger/35 px-2.5 text-[12.5px] text-danger transition-colors hover:bg-danger/10 disabled:opacity-40"
                      >
                        清空回收站{trash && trash.length > 0 ? `（${trash.length}）` : ""}
                      </button>
                    </div>
                  </Row>

                  {trash && (
                    <div className="mt-2 overflow-hidden rounded-md border border-line">
                      {trash.length === 0 && (
                        <p className="px-3 py-6 text-center text-[12.5px] text-faint">
                          回收站是空的
                        </p>
                      )}
                      {trash.map((page) => (
                        <div
                          key={page.id}
                          className="flex items-center gap-2 border-b border-line px-3 py-2 last:border-0"
                        >
                          <PageIcon icon={page.icon} size={14} />
                          <span className="min-w-0 flex-1 truncate text-[13px]">
                            {page.title.trim() || "未命名"}
                          </span>
                          <span className="text-[11px] text-faint">
                            {formatDateTime(page.archivedAt ?? page.updatedAt, loadSettings())}
                          </span>
                          <button
                            onClick={() => restore(page.id)}
                            className="inline-flex items-center gap-1 rounded-[var(--lm-radius-control)] px-2 py-1 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
                          >
                            <ArrowCounterClockwise size={12} />
                            恢复
                          </button>
                          <button
                            onClick={() => void purge(page)}
                            className="inline-flex items-center gap-1 rounded-[var(--lm-radius-control)] px-2 py-1 text-[12px] text-danger transition-colors hover:bg-danger/10"
                          >
                            <Trash size={12} />
                            彻底删除
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              </>
            )}

            {tab === "license" && (
              <Section title="许可证">
                <EntitlementSettings isOwner={role === "owner"} />
              </Section>
            )}

            {tab === "about" && (
              <>
                <Section title="应用">
                  <PwaSettings />
                  <p className="mt-4 border-t border-line pt-4 text-[12px] leading-relaxed text-muted">
                    {APP_DESCRIPTION}
                  </p>
                  <p className="mt-2 text-[12px] leading-relaxed text-faint">
                    首次进入后，侧边栏会自动生成「操作手册」页面，包含常用操作、快捷键与技术栈。
                  </p>
                </Section>
                <Section title="版本">
                  <Row label="拾光" desc="本地优先的个人笔记工具">
                    <span className="text-[13.5px] text-muted">
                      {APP_VERSION}
                    </span>
                  </Row>
                  <Row label="更新" desc="检查发布源是否有新版本，不会自动安装">
                    <UpdateCheck />
                  </Row>
                  <Row label="开发者">
                    <span className="text-[13.5px] text-muted">{APP_AUTHOR}</span>
                  </Row>
                  <Row label="桌面端">
                    <span className="text-[13.5px] text-muted">
                      Tauri 2（Windows）· fnOS 应用包
                    </span>
                  </Row>
                </Section>

                <Section title="技术栈">
                  <Row label="框架">
                    <span className="text-[13.5px] text-muted">
                      Next.js 16 · React 19 · TypeScript
                    </span>
                  </Row>
                  <Row label="编辑器">
                    <span className="text-[13.5px] text-muted">
                      BlockNote 0.57 / ProseMirror
                    </span>
                  </Row>
                  <Row label="样式">
                    <span className="text-[13.5px] text-muted">
                      Tailwind CSS 4
                    </span>
                  </Row>
                  <Row label="存储">
                    <span className="text-[13.5px] text-muted">
                      SQLite / PostgreSQL
                    </span>
                  </Row>
                  <Row label="服务端">
                    <span className="text-[13.5px] text-muted">Node.js 24</span>
                  </Row>
                  <Row label="AI">
                    <span className="text-[13.5px] text-muted">
                      可选 · 兼容 OpenAI 接口
                    </span>
                  </Row>
                </Section>

                <Section title="快捷键">
                  <Row label="命令面板" desc="搜索页面，或输入标题新建">
                    <Kbd>Ctrl/⌘ K</Kbd>
                  </Row>
                  <Row label="快速收集" desc="随时记录灵感">
                    <Kbd>Ctrl/⌘ Shift K</Kbd>
                  </Row>
                  <Row label="保存" desc="立即保存当前页面">
                    <Kbd>Ctrl/⌘ S</Kbd>
                  </Row>
                  <Row label="页内查找">
                    <Kbd>Ctrl/⌘ F</Kbd>
                  </Row>
                  <Row label="专注模式">
                    <Kbd>Ctrl/⌘ Shift F</Kbd>
                  </Row>
                  <Row label="显示 / 隐藏侧栏">
                    <Kbd>Ctrl/⌘ \</Kbd>
                  </Row>
                  <Row label="插入区块" desc="在空行或行尾输入">
                    <Kbd>/</Kbd>
                  </Row>
                  <Row label="加粗 / 斜体" desc="选中文字后">
                    <Kbd>Ctrl/⌘ B / I</Kbd>
                  </Row>
                  <Row label="关闭弹层" desc="或退出专注模式">
                    <Kbd>Esc</Kbd>
                  </Row>
                  <p className="px-0.5 pt-3 text-[11.5px] text-faint">
                    macOS 使用 ⌘，Windows / Linux 使用 Ctrl。
                  </p>
                </Section>
              </>
            )}
          </div>
          <CoverPicker
            open={bgPickerOpen}
            onClose={() => setBgPickerOpen(false)}
            imageOnly
            title="背景图片"
            value={settings.backgroundUrl || null}
            onChange={(value) => {
              if (!value) {
                update({ backgroundType: "none", backgroundUrl: "" });
              } else {
                update({ backgroundType: "image", backgroundUrl: value });
              }
            }}
          />
          <IconPicker
            open={avatarOpen}
            onClose={() => setAvatarOpen(false)}
            onChange={(avatar) => update({ accountAvatar: avatar })}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Section({
  title,
  children,
  pro = false,
}: {
  title: string;
  children: React.ReactNode;
  pro?: boolean;
}) {
  return (
    <section className="mb-9">
      <h3 className="flex items-center gap-2 border-b border-line pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
        <span>{title}</span>
        {pro && <ProBadge />}
      </h3>
      <div>{children}</div>
    </section>
  );
}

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

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-[var(--lm-radius-control)] border border-line bg-surface px-1.5 py-0.5 font-sans text-[11.5px] text-muted">
      {children}
    </kbd>
  );
}
