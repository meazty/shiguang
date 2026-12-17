"use client";

import { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/page/modal";
import {
  Check,
  ChevronDown,
  Copy,
  Lock,
  Sparkles,
} from "@/components/ui/icons";
import { ProBadge } from "@/components/ui/pro-badge";
import { useConfirm } from "@/components/ui/confirm";

const FEATURE_LABELS: Record<string, string> = {
  "ai.advanced": "AI 深度问答与回顾",
  remote_backup: "云端备份",
  sync: "页面同步",
  audit: "审计日志",
};

type LicenseInfo = {
  valid: boolean;
  plan: string | null;
  planLabel: string | null;
  seats: number | null;
  customer: string;
  issuedAt: string | null;
  expiresAt: string | null;
  error: string | null;
};

type EntitlementView = {
  instanceId: string;
  state: "uninitialized" | "trial" | "licensed" | "expired";
  plan: string;
  planLabel: string;
  features: string[];
  seats: number;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  trialDaysLeft: number | null;
  license: LicenseInfo | null;
  licenseConfigured: boolean;
  canManage: boolean;
};

function dateLabel(value: string | null): string {
  if (!value) return "永久";
  return new Date(value).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function stateBadge(data: EntitlementView) {
  switch (data.state) {
    case "licensed":
      return {
        label: `${data.license?.planLabel ?? data.planLabel} 许可证`,
        className: "border-accent/25 bg-accent/10 text-accent",
      };
    case "trial":
      return {
        label: "试用中",
        className:
          "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
      };
    case "expired":
      return {
        label: "试用已结束",
        className: "border-danger/25 bg-danger/10 text-danger",
      };
    default:
      return { label: "免费版", className: "border-line bg-surface text-muted" };
  }
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] text-faint">{label}</p>
      <p className="mt-0.5 truncate text-[12px] text-ink">{value}</p>
    </div>
  );
}

export function EntitlementSettings({ isOwner }: { isOwner: boolean }) {
  const confirm = useConfirm();
  const [data, setData] = useState<EntitlementView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activateOpen, setActivateOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(true);
  const [modalError, setModalError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/entitlement", { cache: "no-store" });
      const json = (await response.json()) as EntitlementView & {
        error?: string;
      };
      if (!response.ok) {
        setError(json.error ?? "读取许可证失败");
        return;
      }
      setData(json);
      setError(null);
    } catch {
      setError("读取许可证失败");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openActivate() {
    setToken("");
    setModalError(null);
    setMessage(null);
    setHelpOpen(true);
    setActivateOpen(true);
  }

  async function activate() {
    if (!token.trim() || busy) return;
    setBusy(true);
    setModalError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/entitlement/license", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = (await response.json()) as EntitlementView & {
        error?: string;
      };
      if (!response.ok) {
        setModalError(json.error ?? "激活失败");
        return;
      }
      setData(json);
      setToken("");
      setActivateOpen(false);
      setMessage("许可证已激活");
      window.dispatchEvent(new Event("shiguang:entitlement-changed"));
    } catch {
      setModalError("激活失败");
    } finally {
      setBusy(false);
    }
  }

  async function deactivate() {
    const ok = await confirm({
      title: "移除许可证",
      description:
        "移除后本实例将立即失去 Pro 功能；如果试用也已结束，相关功能会停用。随时可以重新激活。",
      confirmLabel: "移除",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/entitlement/license", {
        method: "DELETE",
      });
      const json = (await response.json()) as EntitlementView & {
        error?: string;
      };
      if (!response.ok) {
        setError(json.error ?? "移除失败");
        return;
      }
      setData(json);
      setMessage("许可证已移除");
      window.dispatchEvent(new Event("shiguang:entitlement-changed"));
    } catch {
      setError("移除失败");
    } finally {
      setBusy(false);
    }
  }

  async function copyInstanceId() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.instanceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard may be unavailable */
    }
  }

  if (!data) {
    return (
      <p className="pt-4 text-[12px] text-faint">
        {error ?? "正在读取许可证…"}
      </p>
    );
  }

  const badge = stateBadge(data);
  const licenseError =
    data.license && !data.license.valid ? data.license.error : null;
  const licenseValid = data.license?.valid === true;
  const featureTotal = Object.keys(FEATURE_LABELS).length;
  const heading =
    data.state === "licensed"
      ? `${data.license?.planLabel ?? data.planLabel} 已激活`
      : data.state === "trial"
        ? "拾光 Pro 试用中"
        : "升级至 拾光 Pro";
  const validityValue =
    data.state === "licensed"
      ? data.license?.expiresAt
        ? "已授权"
        : "永久有效"
      : data.state === "trial"
        ? `${data.trialDaysLeft ?? 0} 天后到期`
        : "未激活";

  return (
    <div className="space-y-3 pt-4">
      <div className="relative overflow-hidden rounded-[var(--lm-radius-card)] border border-line px-6 py-7 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--lm-accent) 13%, transparent), transparent 68%)",
          }}
        />
        <div className="relative">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-faint">
            拾光 PRO · 许可证管理
          </p>
          <span
            className={`mt-3 inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium ${badge.className}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {badge.label}
          </span>
          <h2 className="mt-3 flex items-center justify-center gap-2 text-[22px] font-semibold tracking-[-0.01em] text-ink">
            {heading}
            {data.state !== "licensed" && <ProBadge />}
          </h2>
          <p className="mx-auto mt-2 max-w-[420px] text-[12.5px] leading-relaxed text-muted">
            {data.state === "trial" &&
              `7 天试用还剩 ${data.trialDaysLeft ?? 0} 天，将于 ${dateLabel(
                data.trialEndsAt,
              )}结束。试用期间可使用全部 Pro 功能。`}
            {data.state === "licensed" &&
              (data.license?.customer
                ? `已授权给 ${data.license.customer}。核心笔记与 Pro 功能均可用。`
                : "许可证有效，核心笔记与 Pro 功能均可用。")}
            {data.state === "expired" &&
              "试用已结束，Pro 功能已停用；核心笔记、编辑、分享与本地备份不受影响。激活许可证后立即恢复。"}
            {data.state === "uninitialized" &&
              "完成实例初始化后会自动开始 7 天试用；也可以直接激活许可证。"}
          </p>

          <div className="mx-auto mt-5 grid max-w-[430px] grid-cols-3 divide-x divide-line border-y border-line/70 py-3">
            <div className="px-2">
              <p className="text-[10.5px] text-faint">账号席位</p>
              <p className="mt-0.5 text-[13px] font-medium text-ink">
                {data.seats} 个
              </p>
              <p className="mt-0.5 text-[10px] text-faint">含管理员</p>
            </div>
            <div className="px-2">
              <p className="text-[10.5px] text-faint">Pro 功能</p>
              <p className="mt-0.5 text-[13px] font-medium text-ink">
                {data.features.length} / {featureTotal} 项
              </p>
              <p className="mt-0.5 text-[10px] text-faint">实例级授权</p>
            </div>
            <div className="px-2">
              <p className="text-[10.5px] text-faint">有效期</p>
              <p className="mt-0.5 text-[13px] font-medium text-ink">
                {validityValue}
              </p>
              <p className="mt-0.5 text-[10px] text-faint">
                {data.state === "licensed"
                  ? data.license?.expiresAt
                    ? `至 ${dateLabel(data.license.expiresAt)}`
                    : "长期有效"
                  : data.state === "trial"
                    ? dateLabel(data.trialEndsAt)
                    : "激活后生效"}
              </p>
            </div>
          </div>

          {isOwner ? (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={openActivate}
                disabled={busy || !data.licenseConfigured}
                className="flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] lm-btn-accent px-4 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Sparkles size={13} />
                {licenseValid ? "更换许可证" : "激活许可证"}
              </button>
              {licenseValid && (
                <button
                  type="button"
                  onClick={() => void deactivate()}
                  disabled={busy}
                  className="lm-btn-secondary h-8 px-3 text-[12px] disabled:opacity-50"
                >
                  移除许可证
                </button>
              )}
              {message && (
                <span className="text-[11.5px] text-accent">{message}</span>
              )}
            </div>
          ) : (
            <p className="mt-5 text-[12px] leading-relaxed text-faint">
              许可证由实例管理员管理。如需 Pro 功能，请联系管理员激活。
            </p>
          )}

          {!data.licenseConfigured && (
            <p className="mt-3 text-[11.5px] leading-relaxed text-danger">
              服务器许可证公钥配置无效（SHIGUANG_LICENSE_PUBLIC_KEY），暂时无法激活。
            </p>
          )}
          {licenseError && (
            <p className="mt-3 text-[11.5px] leading-relaxed text-danger">
              许可证无效：{licenseError}
            </p>
          )}
          {error && (
            <p className="mt-3 text-[11.5px] leading-relaxed text-danger">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-1.5 border-t border-line/70 pt-4">
            {Object.entries(FEATURE_LABELS).map(([key, label]) => {
              const enabled = data.features.includes(key);
              return (
                <span
                  key={key}
                  className={`inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-[11px] ${
                    enabled
                      ? "border-line bg-bg/60 text-muted"
                      : "border-dashed border-line/70 text-faint"
                  }`}
                >
                  {enabled ? <Check size={11} /> : <Lock size={11} />}
                  {label}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {licenseValid && data.license && (
        <div className="relative overflow-hidden rounded-[var(--lm-radius-card)] border border-line p-5">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(135deg, color-mix(in srgb, var(--lm-accent) 10%, transparent), transparent 58%)",
            }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-7 right-1 select-none text-[80px] font-bold leading-none tracking-tighter text-ink/[0.04]"
          >
            PRO
          </span>
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[var(--lm-radius-control)] bg-accent/10 text-accent">
                  <Sparkles size={15} />
                </span>
                <div>
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-faint">
                    Shiguang License
                  </p>
                  <p className="text-[14px] font-semibold text-ink">
                    {data.license.planLabel ?? data.planLabel} 许可证
                  </p>
                </div>
              </div>
              <span className="inline-flex h-6 items-center rounded-full border border-line bg-bg/70 px-2.5 text-[11px] text-muted">
                {data.license.expiresAt
                  ? `有效期至 ${dateLabel(data.license.expiresAt)}`
                  : "永久授权"}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line/70 pt-4 sm:grid-cols-4">
              <Meta
                label="授权对象"
                value={data.license.customer || "未填写"}
              />
              <Meta
                label="账号席位"
                value={`${data.license.seats ?? data.seats} 个`}
              />
              <Meta
                label="签发日期"
                value={
                  data.license.issuedAt
                    ? dateLabel(data.license.issuedAt)
                    : "未记录"
                }
              />
              <Meta
                label="有效期"
                value={
                  data.license.expiresAt
                    ? dateLabel(data.license.expiresAt)
                    : "永久有效"
                }
              />
            </div>
          </div>
        </div>
      )}

      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[12px] font-medium text-ink">实例 ID</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
              签发许可证时需要这个 ID；它只标识本实例，不包含任何笔记内容。
            </p>
          </div>
          <button
            type="button"
            onClick={() => void copyInstanceId()}
            className="lm-btn-secondary h-8 gap-1.5 px-2.5 text-[12px]"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? "已复制" : "复制"}
          </button>
        </div>
        <code className="mt-3 block truncate rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2 font-mono text-[11.5px] text-muted">
          {data.instanceId}
        </code>
      </div>

      {isOwner && (
        <Modal
          open={activateOpen}
          onClose={() => {
            if (!busy) setActivateOpen(false);
          }}
          title="激活 Pro 许可证"
          width={560}
          footer={
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActivateOpen(false)}
                disabled={busy}
                className="lm-btn-secondary h-8 px-3.5 text-[12px] disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void activate()}
                disabled={busy || !token.trim() || !data.licenseConfigured}
                className="flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] lm-btn-accent px-4 text-[12px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Check size={13} />
                {busy ? "校验中…" : "立即激活"}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-[12.5px] leading-relaxed text-muted">
              粘贴购买或续期后收到的许可证。校验通过后立即生效，不会影响已有笔记。
            </p>
            {!data.licenseConfigured && (
              <p className="rounded-[var(--lm-radius-control)] border border-danger/40 px-3 py-2 text-[12px] leading-relaxed text-danger">
                服务器许可证公钥配置无效（SHIGUANG_LICENSE_PUBLIC_KEY），暂时无法激活。
              </p>
            )}
            <textarea
              value={token}
              onChange={(event) => setToken(event.target.value)}
              rows={5}
              spellCheck={false}
              autoFocus
              placeholder="SGL1.…"
              className="lm-field w-full resize-y px-3 py-2 font-mono text-[11.5px] leading-relaxed outline-none placeholder:text-faint"
            />
            <div className="overflow-hidden rounded-[var(--lm-radius-control)] border border-line">
              <button
                type="button"
                onClick={() => setHelpOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] font-medium text-ink transition-colors hover:bg-hover"
              >
                如何获取许可证？
                <ChevronDown
                  size={14}
                  className={`shrink-0 text-faint transition-transform ${
                    helpOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {helpOpen && (
                <ol className="space-y-2 border-t border-dashed border-line px-3 py-3 text-[11.5px] leading-relaxed text-muted">
                  <li className="flex gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface text-[9.5px] font-medium text-faint">
                      1
                    </span>
                    <span>
                      复制上方「实例 ID」，发送给许可证签发方。
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface text-[9.5px] font-medium text-faint">
                      2
                    </span>
                    <span>
                      签发方会离线生成绑定此实例的许可证（以 SGL1. 开头），发送给你。
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface text-[9.5px] font-medium text-faint">
                      3
                    </span>
                    <span>
                      把完整许可证粘贴到上方输入框，点击「立即激活」即可。
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface text-[9.5px] font-medium text-faint">
                      4
                    </span>
                    <span>
                      许可证到期前可再次激活新许可证完成续期，不会丢失数据。
                    </span>
                  </li>
                </ol>
              )}
            </div>
            {modalError && (
              <p className="text-[11.5px] leading-relaxed text-danger">
                {modalError}
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
