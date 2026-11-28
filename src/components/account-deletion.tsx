"use client";

import { useEffect, useState } from "react";
import { useConfirm } from "@/components/ui/confirm";

type Deletion = { requestedAt: string; deleteAt: string } | null;

export function AccountDeletion() {
  const confirm = useConfirm();
  const [deletion, setDeletion] = useState<Deletion>(null);
  const [role, setRole] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/account/deletion");
    if (!response.ok) return;
    const data = (await response.json()) as {
      deletion?: Deletion;
      role?: string;
    };
    setDeletion(data.deletion ?? null);
    setRole(data.role ?? null);
  }

  useEffect(() => {
    void load();
  }, []);

  if (role === "owner") {
    return (
      <p className="pt-3 text-[12px] leading-relaxed text-faint">
        管理员账号不能注销。如需删除请先移交管理员权限。
      </p>
    );
  }

  if (deletion) {
    const days = Math.max(
      0,
      Math.ceil(
        (new Date(deletion.deleteAt).getTime() - Date.now()) / 86400000,
      ),
    );
    return (
      <div className="pt-3">
        <p className="text-[12.5px] leading-relaxed text-muted">
          账号将在{" "}
          <span className="font-medium text-ink">
            {new Date(deletion.deleteAt).toLocaleString("zh-CN")}
          </span>{" "}
          自动删除，包括全部笔记、附件和工作空间。
        </p>
        <p className="mt-1 text-[11.5px] text-danger">
          还剩 {days} 天，期间可随时取消。
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await fetch("/api/account/deletion", { method: "DELETE" });
              setDeletion(null);
              setMessage("已取消注销，账号继续保留。");
            } finally {
              setBusy(false);
            }
          }}
          className="lm-btn-secondary mt-3 h-8 px-3 text-[12px]"
        >
          取消注销
        </button>
        {message && <p className="mt-2 text-[11.5px] text-accent">{message}</p>}
      </div>
    );
  }

  return (
    <div className="pt-3">
      <p className="text-[12px] leading-relaxed text-faint">
        注销后 7 天内可取消；到期会删除该账号的全部笔记、附件和工作空间，无法恢复。
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          const ok = await confirm({
            title: "注销账号",
            description:
              "账号将在 7 天后被永久删除，包括全部笔记、附件和工作空间。7 天内可以取消。",
            confirmLabel: "申请注销",
            danger: true,
          });
          if (!ok) return;
          setBusy(true);
          try {
            const response = await fetch("/api/account/deletion", {
              method: "POST",
            });
            const data = (await response.json()) as {
              deletion?: Deletion;
              error?: string;
            };
            if (!response.ok) throw new Error(data.error ?? "申请失败");
            setDeletion(data.deletion ?? null);
          } catch (error) {
            setMessage((error as Error).message);
          } finally {
            setBusy(false);
          }
        }}
        className="mt-3 h-8 rounded-[var(--lm-radius-control)] border border-danger/40 px-3 text-[12px] text-danger transition-colors hover:bg-danger/10"
      >
        注销账号
      </button>
      {message && <p className="mt-2 text-[11.5px] text-danger">{message}</p>}
    </div>
  );
}
