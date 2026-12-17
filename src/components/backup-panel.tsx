"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowCounterClockwise,
  History,
  Link,
  Trash,
  Upload,
} from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import { Select, Toggle } from "@/components/ui/controls";
import { ProBadge } from "@/components/ui/pro-badge";
import { Modal } from "@/components/page/modal";
import { cn, relativeTime } from "@/lib/utils";

type Backup = { name: string; size: number; createdAt: string };
type RemoteBackup = {
  key: string;
  name: string;
  size: number;
  updatedAt: string;
};
type Retention = { local: number; remote: number };
type DavInfo = {
  configured: boolean;
  url: string;
  username: string;
  hasPassword: boolean;
};
const fieldClass =
  "lm-field h-8 w-full px-2.5 text-[12.5px] outline-none placeholder:text-faint";
const RETENTION_OPTIONS = [3, 5, 7, 10, 14, 30, 60];
type Health = {
  ok: boolean;
  integrity: string;
  pages: number;
  latestBackup: Backup | null;
  backupIntegrity: string | null;
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function BackupPanel() {
  const confirm = useConfirm();
  const [backups, setBackups] = useState<Backup[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [remote, setRemote] = useState<RemoteBackup[] | null>(null);
  const [remoteProvider, setRemoteProvider] = useState<string | null>(null);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [dav, setDav] = useState<DavInfo | null>(null);
  const [davOpen, setDavOpen] = useState(false);
  const [davForm, setDavForm] = useState({
    url: "",
    username: "",
    password: "",
  });
  const [davBusy, setDavBusy] = useState(false);
  const [davMessage, setDavMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const pgFileRef = useRef<HTMLInputElement>(null);
  const [retention, setRetention] = useState<Retention>({ local: 7, remote: 10 });
  const [backupSchedule, setBackupSchedule] = useState<{
    enabled: boolean;
    time: string;
    lastRunAt: string | null;
    lastOk: boolean | null;
    lastError: string | null;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [passwordPrompt, setPasswordPrompt] = useState<
    null | "export" | "restore"
  >(null);
  const [passwordValue, setPasswordValue] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/backups");
      const data = (await response.json()) as { backups?: Backup[] };
      setBackups(data.backups ?? []);
    } catch {
      setBackups([]);
    }
  }, []);

  const loadSchedule = useCallback(async () => {
    try {
      const response = await fetch("/api/schedules");
      if (!response.ok) return;
      const data = (await response.json()) as {
        backup?: { enabled: boolean; time: string };
        status?: {
          backupLastRunAt?: string | null;
          backupLastOk?: boolean | null;
          backupLastError?: string | null;
        };
      };
      if (!data.backup) return;
      setBackupSchedule({
        enabled: data.backup.enabled,
        time: data.backup.time,
        lastRunAt: data.status?.backupLastRunAt ?? null,
        lastOk: data.status?.backupLastOk ?? null,
        lastError: data.status?.backupLastError ?? null,
      });
    } catch {
      /* schedule settings are optional */
    }
  }, []);

  const saveSchedule = useCallback(
    async (patch: { enabled?: boolean; time?: string }) => {
      setBackupSchedule((prev) => (prev ? { ...prev, ...patch } : prev));
      try {
        const response = await fetch("/api/schedules", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ backup: patch }),
        });
        const data = (await response.json()) as {
          backup?: { enabled: boolean; time: string };
        };
        if (response.ok && data.backup) {
          const saved = data.backup;
          setBackupSchedule((prev) =>
            prev
              ? { ...prev, enabled: saved.enabled, time: saved.time }
              : prev,
          );
        }
      } catch {
        /* keep optimistic value */
      }
    },
    [],
  );

  const loadRetention = useCallback(async () => {
    try {
      const response = await fetch("/api/backups/retention");
      const data = (await response.json()) as { retention?: Retention };
      if (data.retention) setRetention(data.retention);
    } catch {
      /* keep defaults */
    }
  }, []);

  const saveRetention = useCallback(
    async (patch: Partial<Retention>) => {
      const next = { ...retention, ...patch };
      setRetention(next);
      try {
        const response = await fetch("/api/backups/retention", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(next),
        });
        const data = (await response.json()) as { retention?: Retention };
        if (data.retention) setRetention(data.retention);
        await load();
      } catch {
        /* keep optimistic value */
      }
    },
    [load, retention],
  );

  const checkHealth = useCallback(async () => {
    setChecking(true);
    try {
      const response = await fetch("/api/backups/health");
      const data = (await response.json()) as Health;
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setChecking(false);
    }
  }, []);

  const loadRemote = useCallback(async () => {
    try {
      const response = await fetch("/api/backups/remote");
      const data = (await response.json()) as {
        configured?: boolean;
        provider?: string;
        items?: RemoteBackup[];
        error?: string;
      };
      if (!data.configured) {
        setRemote(null);
        setRemoteProvider(null);
        setRemoteError(null);
        return;
      }
      setRemote(data.items ?? []);
      setRemoteProvider(data.provider ?? null);
      setRemoteError(data.error ?? null);
    } catch {
      setRemote(null);
      setRemoteProvider(null);
      setRemoteError("云端备份不可用");
    }
  }, []);

  const loadDav = useCallback(async () => {
    try {
      const response = await fetch("/api/backups/webdav");
      if (!response.ok) {
        setDav(null);
        return;
      }
      const data = (await response.json()) as DavInfo;
      setDav(data);
      setDavForm({ url: data.url, username: data.username, password: "" });
    } catch {
      setDav(null);
    }
  }, []);

  async function testDav() {
    setDavBusy(true);
    setDavMessage(null);
    try {
      const response = await fetch("/api/backups/webdav", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "test", ...davForm }),
      });
      const data = (await response.json()) as { error?: string };
      setDavMessage(response.ok ? "连接成功" : (data.error ?? "连接失败"));
    } catch {
      setDavMessage("连接失败");
    } finally {
      setDavBusy(false);
    }
  }

  async function saveDav() {
    setDavBusy(true);
    setDavMessage(null);
    try {
      const response = await fetch("/api/backups/webdav", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "save", ...davForm }),
      });
      const data = (await response.json()) as DavInfo & { error?: string };
      if (!response.ok) {
        setDavMessage(data.error ?? "保存失败");
        return;
      }
      setDavMessage(null);
      setDavOpen(false);
      setMessage("WebDAV 云端备份已启用");
      await Promise.all([loadDav(), loadRemote()]);
    } catch {
      setDavMessage("保存失败");
    } finally {
      setDavBusy(false);
    }
  }

  async function clearDav() {
    const ok = await confirm({
      title: "停用 WebDAV 备份",
      description: "将清除服务器地址与账号配置，已上传的云端快照不会删除。",
      confirmLabel: "停用",
      danger: true,
    });
    if (!ok) return;
    setDavBusy(true);
    try {
      await fetch("/api/backups/webdav", { method: "DELETE" });
      setDavOpen(false);
      setDavMessage(null);
      await Promise.all([loadDav(), loadRemote()]);
    } finally {
      setDavBusy(false);
    }
  }

  useEffect(() => {
    void load();
    void loadRetention();
    void loadSchedule();
    void checkHealth();
    void loadRemote();
    void loadDav();
    void fetch("/api/database/status")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { provider?: string } | null) => {
        if (data?.provider) setProvider(data.provider);
      })
      .catch(() => {});
  }, [load, loadRetention, checkHealth, loadRemote, loadDav]);

  async function restorePostgres(file: File, password?: string) {
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("file", file);
      if (password) form.set("password", password);
      const response = await fetch("/api/backups/restore-pg", {
        method: "POST",
        body: form,
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "恢复失败");
        return;
      }
      setMessage("PostgreSQL 备份已恢复，请刷新页面并重新登录。");
    } catch {
      setMessage("恢复失败");
    } finally {
      setBusy(false);
    }
  }

  async function exportPgEncrypted(password: string) {
    const response = await fetch(
      `/api/backups/export?password=${encodeURIComponent(password)}`,
    );
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      setMessage(data.error ?? "加密导出失败");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `shiguang-pg-${new Date().toISOString().slice(0, 10)}.sgb`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage("加密 JSON 已下载");
  }

  function pickEncryptedBackup(password: string) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".sgb";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) void restorePostgres(file, password);
    };
    input.click();
  }

  function startPasswordPrompt(kind: "export" | "restore") {
    setPasswordPrompt(kind);
    setPasswordValue("");
    setPasswordError(null);
  }

  function submitPassword() {
    const value = passwordValue;
    if (passwordPrompt === "export" && value.length < 6) {
      setPasswordError("密码至少 6 位");
      return;
    }
    if (!value) {
      setPasswordError("请输入密码");
      return;
    }
    const kind = passwordPrompt;
    setPasswordPrompt(null);
    setPasswordValue("");
    setPasswordError(null);
    if (kind === "export") void exportPgEncrypted(value);
    else pickEncryptedBackup(value);
  }

  async function uploadRemote() {
    setRemoteBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/backups/remote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "upload" }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "云端上传失败");
        return;
      }
      setMessage("已上传到云端");
      await loadRemote();
    } catch {
      setMessage("云端上传失败");
    } finally {
      setRemoteBusy(false);
    }
  }

  async function restoreRemote(item: RemoteBackup) {
    const label = item.name.replace(/^shiguang-/, "").replace(/\.db$/, "");
    const ok = await confirm({
      title: "从云端恢复",
      description: `用云端 ${label} 的快照覆盖当前数据？当前状态会先另存为 before-restore。`,
      confirmLabel: "下载并恢复",
      danger: true,
    });
    if (!ok) return;
    setRemoteBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/backups/remote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "restore", key: item.key }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "云端恢复失败");
        setRemoteBusy(false);
        return;
      }
      setMessage("已从云端恢复，正在刷新…");
      setTimeout(() => window.location.reload(), 600);
    } catch {
      setMessage("云端恢复失败");
      setRemoteBusy(false);
    }
  }

  async function deleteRemote(item: RemoteBackup) {
    const ok = await confirm({
      title: "删除云端备份",
      description: `删除 ${item.name}？本地快照不受影响。`,
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    setRemoteBusy(true);
    try {
      await fetch("/api/backups/remote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", key: item.key }),
      });
      await loadRemote();
    } finally {
      setRemoteBusy(false);
    }
  }

  async function backupNow() {
    setBusy(true);
    setMessage(null);
    try {
      await fetch("/api/backups", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      await load();
      await checkHealth();
      setMessage("已生成今天的快照");
    } finally {
      setBusy(false);
    }
  }

  async function restore(name: string) {
    const label = name.replace(/^shiguang-/, "").replace(/\.db$/, "");
    const ok = await confirm({
      title: "恢复备份",
      description: `用 ${label} 的快照覆盖当前数据？当前状态会先另存一份。`,
      confirmLabel: "恢复",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/backups/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        setMessage("恢复失败，请查看服务端日志");
        setBusy(false);
        return;
      }
      setMessage("已恢复，正在刷新…");
      setTimeout(() => window.location.reload(), 600);
    } catch {
      setMessage("恢复失败");
      setBusy(false);
    }
  }

  async function exportEncrypted() {
    const password = window.prompt("设置加密备份密码（至少 6 位）");
    if (!password) return;
    const response = await fetch(
      `/api/backups/encrypted?password=${encodeURIComponent(password)}`,
    );
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      setMessage(data.error ?? "加密导出失败");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `shiguang-${new Date().toISOString().slice(0, 10)}.sgb`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage("加密备份已下载，请妥善保存密码");
  }

  async function restoreEncrypted() {
    const password = window.prompt("输入加密备份密码");
    if (!password) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".sgb";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const form = new FormData();
      form.append("file", file);
      form.append("password", password);
      setBusy(true);
      const response = await fetch("/api/backups/encrypted", {
        method: "POST",
        body: form,
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "恢复失败");
        setBusy(false);
        return;
      }
      setMessage("已恢复，正在刷新…");
      setTimeout(() => window.location.reload(), 600);
    };
    input.click();
  }

  const passwordModal = (
    <Modal
      open={passwordPrompt !== null}
      onClose={() => setPasswordPrompt(null)}
      title={passwordPrompt === "export" ? "加密导出" : "加密恢复"}
      width={420}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setPasswordPrompt(null)}
            className="h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12px] text-muted transition-colors hover:bg-hover"
          >
            取消
          </button>
          <button
            type="submit"
            form="backup-password-form"
            className="h-8 rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12px] font-medium transition-opacity hover:opacity-90"
          >
            {passwordPrompt === "export" ? "导出" : "选择文件"}
          </button>
        </div>
      }
    >
      <form
        id="backup-password-form"
        onSubmit={(event) => {
          event.preventDefault();
          submitPassword();
        }}
      >
        <p className="text-[12px] leading-relaxed text-faint">
          {passwordPrompt === "export"
            ? "为备份设置加密密码（至少 6 位），恢复时需要输入同一密码。"
            : "输入该备份的加密密码，然后选择 .sgb 文件。"}
        </p>
        <input
          data-dialog-autofocus
          type="password"
          value={passwordValue}
          onChange={(event) => {
            setPasswordValue(event.target.value);
            setPasswordError(null);
          }}
          placeholder={passwordPrompt === "export" ? "至少 6 位" : "加密密码"}
          autoComplete="off"
          className={cn(fieldClass, "mt-3")}
        />
        {passwordError && (
          <p className="mt-1.5 text-[11.5px] text-danger">{passwordError}</p>
        )}
      </form>
    </Modal>
  );

  if (provider === "postgres") {
    return (
      <div className="mt-3 rounded-[var(--lm-radius-card)] border border-line bg-bg p-4">
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
          <Archive size={14} />
          PostgreSQL 备份
        </p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-faint">
          导出全部业务表为 JSON；恢复前会自动保存当前库快照。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href="/api/backups/export"
            className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-ink"
          >
            导出 JSON
          </a>
          <button
            type="button"
            onClick={() => startPasswordPrompt("export")}
            className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-ink"
          >
            加密导出
          </button>
          <button
            type="button"
            onClick={() => startPasswordPrompt("restore")}
            className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-ink"
          >
            加密恢复
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => pgFileRef.current?.click()}
            className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-ink disabled:opacity-40"
          >
            恢复 JSON
          </button>
          <input
            ref={pgFileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void restorePostgres(file);
              event.target.value = "";
            }}
          />
        </div>
        {message ? (
          <p className="mt-3 text-[11.5px] text-faint">{message}</p>
        ) : null}
        {passwordModal}
      </div>
    );
  }
  return (
    <div className="mt-3 overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-bg">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <Archive size={14} />
            本地快照
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-faint">
            每天首次打开时自动生成，保留最近 7 份
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void backupNow()}
            className="flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <History size={13} />
            {busy ? "备份中…" : "立即备份"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void exportEncrypted()}
            className="lm-btn-secondary flex h-8 items-center px-2.5 text-[11.5px]"
          >
            加密导出
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void restoreEncrypted()}
            className="lm-btn-secondary flex h-8 items-center px-2.5 text-[11.5px]"
          >
            加密恢复
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={() => void checkHealth()}
            className="lm-btn-secondary flex items-center transition-colors disabled:opacity-50"
          >
            {checking ? "检查中…" : "检查数据"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-line bg-surface/40 px-4 py-2.5 text-[11.5px] text-muted">
        <span className="flex items-center gap-1.5">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              health?.ok === false ? "bg-danger" : "bg-accent",
            )}
          />
          {health
            ? health.ok
              ? `数据正常 · ${health.pages} 个页面`
              : "完整性检查未通过"
            : checking
              ? "正在检查数据…"
              : "尚未检查"}
        </span>
        {health?.latestBackup && (
          <span className="text-faint">
            最近备份 {relativeTime(health.latestBackup.createdAt)}
            {health.backupIntegrity && health.backupIntegrity !== "ok"
              ? " · 备份异常"
              : " · 备份可读"}
          </span>
        )}
      </div>

      {backupSchedule && (
        <div className="border-b border-line px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-ink">定时备份</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
                每天按服务器时间自动生成快照
                {remote !== null
                  ? "，并上传最新快照到云端（需 Pro 许可证）。"
                  : "。"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                aria-label="定时备份时间"
                value={backupSchedule.time}
                disabled={!backupSchedule.enabled}
                onChange={(event) => {
                  const time = event.target.value;
                  if (time) void saveSchedule({ time });
                }}
                className="lm-field h-7 px-2 text-[11.5px] outline-none disabled:opacity-40"
              />
              <Toggle
                label="定时备份"
                checked={backupSchedule.enabled}
                onChange={(enabled) => void saveSchedule({ enabled })}
              />
            </div>
          </div>
          {backupSchedule.lastRunAt && (
            <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
              <span
                className={cn(
                  "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                  backupSchedule.lastOk === false ? "bg-danger" : "bg-accent",
                )}
              />
              <span>
                上次自动备份 {relativeTime(backupSchedule.lastRunAt)}
                {backupSchedule.lastError ? (
                  <span className="text-danger">
                    {" "}
                    · {backupSchedule.lastError}
                  </span>
                ) : null}
              </span>
            </p>
          )}
        </div>
      )}

      <div className="px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-faint">最近备份</p>
          <span className="text-[10.5px] text-faint">{backups.length} 份</span>
        </div>
        {backups.length === 0 ? (
          <div className="mt-2 rounded-[var(--lm-radius-control)] border border-dashed border-line px-3 py-3 text-[11.5px] text-faint">
            还没有本地快照，点击「立即备份」生成第一份。
          </div>
        ) : (
          <div className="mt-1">
            {backups.slice(0, 7).map((backup, index) => (
              <div
                key={backup.name}
                className="flex items-center gap-3 border-b border-line/70 py-2 last:border-0"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-faint">
                  <History size={13} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[12.5px] text-ink">
                    <span className="truncate">
                      {backup.name.replace(/^shiguang-/, "").replace(/\.db$/, "")}
                    </span>
                    {index === 0 && (
                      <span className="shrink-0 rounded-full bg-accent-soft px-1.5 py-0.5 text-[9.5px] text-accent">
                        最新
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-faint">
                    {formatSize(backup.size)} · {relativeTime(backup.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void restore(backup.name)}
                  className="flex h-7 shrink-0 items-center gap-1 rounded-[var(--lm-radius-control)] border border-transparent px-2 text-[11.5px] text-faint transition-colors hover:border-line hover:bg-hover hover:text-ink disabled:opacity-50"
                  title="用这份快照覆盖当前数据"
                >
                  <ArrowCounterClockwise size={12} />
                  恢复
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-line px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
              云端备份
              <ProBadge />
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
              {remote === null
                ? "尚未配置。可用 WebDAV 把每日快照同步到自己的服务器。"
                : remoteProvider === "s3"
                  ? "上传到 S3，可跨设备恢复"
                  : "上传到 WebDAV，可跨设备恢复"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {remote === null ? (
              dav !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setDavOpen((open) => !open);
                    setDavMessage(null);
                  }}
                  className="flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] border border-line px-2 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
                >
                  <Link size={12} />
                  {davOpen ? "收起配置" : "配置 WebDAV"}
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  disabled={remoteBusy}
                  onClick={() => void uploadRemote()}
                  className="flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] border border-line px-2 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
                >
                  <Upload size={12} />
                  {remoteBusy ? "处理中…" : "上传今日快照"}
                </button>
                {remoteProvider === "webdav" && (
                  <button
                    type="button"
                    onClick={() => {
                      setDavOpen((open) => !open);
                      setDavMessage(null);
                    }}
                    className="flex h-7 items-center rounded-[var(--lm-radius-control)] px-1.5 text-[11.5px] text-faint transition-colors hover:bg-hover hover:text-ink"
                  >
                    设置
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {remote !== null &&
          (remote.length === 0 ? (
            <div className="mt-2 rounded-[var(--lm-radius-control)] border border-dashed border-line px-3 py-3 text-[11.5px] text-faint">
              云端还没有备份，上传今日快照作为第一份。
            </div>
          ) : (
            <div className="mt-1">
              {remote.slice(0, 3).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center gap-3 border-b border-line/70 py-2 last:border-0"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-faint">
                    <Upload size={13} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] text-ink">
                      {item.name.replace(/^shiguang-/, "").replace(/\.db$/, "")}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-faint">
                      {formatSize(item.size)} · {relativeTime(item.updatedAt)}
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={remoteBusy}
                      onClick={() => void restoreRemote(item)}
                      title="下载并恢复这份云端备份"
                      className="flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] px-1.5 text-[11.5px] text-faint transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
                    >
                      <ArrowCounterClockwise size={12} />
                      恢复
                    </button>
                    <button
                      type="button"
                      disabled={remoteBusy}
                      onClick={() => void deleteRemote(item)}
                      title="删除云端备份"
                      className="flex h-7 w-6 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                    >
                      <Trash size={12} />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          ))}
        {davOpen && (
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3">
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-[11px] text-faint">服务器地址</span>
              <input
                className={fieldClass}
                value={davForm.url}
                onChange={(event) =>
                  setDavForm({ ...davForm, url: event.target.value })
                }
                placeholder="https://dav.example.com/remote.php/dav/files/me/"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-faint">用户名</span>
              <input
                className={fieldClass}
                value={davForm.username}
                onChange={(event) =>
                  setDavForm({ ...davForm, username: event.target.value })
                }
                autoComplete="off"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-faint">密码</span>
              <input
                type="password"
                className={fieldClass}
                value={davForm.password}
                onChange={(event) =>
                  setDavForm({ ...davForm, password: event.target.value })
                }
                placeholder={
                  dav?.hasPassword ? "已保存，留空保持不变" : "可留空"
                }
                autoComplete="new-password"
              />
            </label>
            <div className="col-span-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={davBusy}
                onClick={() => void saveDav()}
                className="lm-btn-accent h-7 rounded-[var(--lm-radius-control)] px-2.5 text-[11.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                保存
              </button>
              <button
                type="button"
                disabled={davBusy}
                onClick={() => void testDav()}
                className="flex h-7 items-center rounded-[var(--lm-radius-control)] border border-line px-2 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                {davBusy ? "处理中…" : "测试连接"}
              </button>
              {dav?.configured && (
                <button
                  type="button"
                  disabled={davBusy}
                  onClick={() => void clearDav()}
                  className="flex h-7 items-center rounded-[var(--lm-radius-control)] px-1.5 text-[11.5px] text-faint transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                >
                  停用
                </button>
              )}
              {davMessage && (
                <span className="text-[11px] text-faint">{davMessage}</span>
              )}
            </div>
            <p className="col-span-2 text-[10.5px] leading-relaxed text-faint">
              地址指向已存在的目录，快照写入其下的 backups/（自动创建），文件名 shiguang-日期.db；上传时按云端保留份数自动清理旧快照。
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 text-[11.5px]">
        <span className="text-faint">保留份数</span>
        <label className="flex items-center gap-1.5 text-muted">
          本地
          <Select
            value={String(retention.local)}
            size="xs"
            width={44}
            ariaLabel="本地备份保留份数"
            options={RETENTION_OPTIONS.map((value) => ({
              value: String(value),
              label: String(value),
            }))}
            onChange={(value) => void saveRetention({ local: Number(value) })}
          />
          份
        </label>
        <label
          className={cn(
            "flex items-center gap-1.5 text-muted",
            remote === null && "opacity-40",
          )}
        >
          云端
          <Select
            value={String(retention.remote)}
            size="xs"
            width={44}
            disabled={remote === null}
            ariaLabel="云端备份保留份数"
            options={RETENTION_OPTIONS.map((value) => ({
              value: String(value),
              label: String(value),
            }))}
            onChange={(value) => void saveRetention({ remote: Number(value) })}
          />
          份
        </label>
        <span className="ml-auto text-[10.5px] text-faint">
          超出后自动清理
        </span>
      </div>

      {(message || remoteError) && (
        <div className="border-t border-line px-4 py-2.5 text-[11.5px] leading-relaxed">
          {remoteError ? (
            <span className="text-danger">{remoteError}</span>
          ) : (
            <span className="text-faint">{message}</span>
          )}
        </div>
      )}
    </div>
  );
}