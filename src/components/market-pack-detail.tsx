"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Puzzle } from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import type { MarketPackView } from "@/lib/market";
import { cn } from "@/lib/utils";

function filePacks(value: unknown): Array<Record<string, unknown>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const input = value as Record<string, unknown>;
  const list = Array.isArray(input.packs)
    ? input.packs
    : input.pack !== undefined
      ? [input.pack]
      : [input];
  return list.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object" && !Array.isArray(item),
  );
}

export function MarketPackDetail({ packId }: { packId: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pack, setPack] = useState<MarketPackView | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      const response = await fetch(`/api/market/${encodeURIComponent(packId)}`);
      const data = (await response.json().catch(() => ({}))) as {
        pack?: MarketPackView;
        canManage?: boolean;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "加载失败");
      setPack(data.pack ?? null);
      setCanManage(Boolean(data.canManage));
      setError(null);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packId]);

  async function run(
    path: string,
    method: string,
    body?: unknown,
    done = "操作完成",
    after?: () => void,
  ) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch(path, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "操作失败");
      if (after) {
        after();
        return;
      }
      await load();
      setMessage(done);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function action(name: "install" | "upgrade" | "repair") {
    if (!pack) return;
    const labels = {
      install: "已安装，可在新建页面的「我的模板」中使用",
      upgrade: `已升级到 v${pack.version}`,
      repair: "模板已修复",
    };
    return run(
      "/api/market/install",
      "POST",
      { packId: pack.id, action: name },
      labels[name],
    );
  }

  function toggle() {
    if (!pack?.install) return;
    const enabled = pack.install.status !== "enabled";
    return run(
      `/api/market/${encodeURIComponent(pack.id)}/status`,
      "POST",
      { enabled },
      enabled ? "已启用" : "已停用，模板入口已移除",
    );
  }

  async function uninstall() {
    if (!pack) return;
    const ok = await confirm({
      title: "卸载模板包",
      description: `卸载「${pack.name}」会移除它提供的模板入口，已经创建的页面不受影响。`,
      confirmLabel: "卸载",
      danger: true,
    });
    if (!ok) return;
    await run(`/api/market/${encodeURIComponent(pack.id)}`, "DELETE", undefined, "已卸载");
  }

  async function removePack() {
    if (!pack) return;
    const ok = await confirm({
      title: "删除模板包",
      description: `从市场删除「${pack.name}」后需要重新导入才能再次安装。`,
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    await run(
      `/api/market/packs/${encodeURIComponent(pack.id)}`,
      "DELETE",
      undefined,
      "已从市场删除",
      () => router.push("/market"),
    );
  }

  async function importFile(file: File) {
    if (!pack || importing) return;
    setImporting(true);
    setMessage(null);
    setError(null);
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const target = filePacks(parsed).find((item) => item.id === pack.id);
      if (!target) {
        throw new Error(`文件中没有 id 为「${pack.id}」的模板包`);
      }
      const response = await fetch("/api/market/packs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pack: target }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "更新失败");
      await load();
      setMessage("模板包已更新");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const install = pack?.install ?? null;
  const outdated = Boolean(install && pack && install.version !== pack.version);
  const incomplete = Boolean(
    install && pack && install.templateCount !== pack.pages.length,
  );

  return (
    <div className="page-shell mx-auto w-full px-6 py-10 md:px-10">
      <Link
        href="/market"
        className="inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        返回模板市场
      </Link>

      {loading ? (
        <div className="mt-6 h-40 animate-pulse rounded-[var(--lm-radius-card)] border border-line bg-surface/60" />
      ) : !pack ? (
        <p className="mt-8 text-[12.5px] text-danger">{error ?? "模板包不存在"}</p>
      ) : (
        <>
          <div className="mt-8 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--lm-radius-card)] bg-surface text-[24px]">
                {pack.icon}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[24px] font-bold leading-tight tracking-[-0.02em]">
                    {pack.name}
                  </h1>
                  <span className="rounded-full border border-line px-1.5 py-0.5 text-[10px] text-faint">
                    v{pack.version}
                  </span>
                  {pack.custom && (
                    <span className="rounded-full border border-line px-1.5 py-0.5 text-[10px] text-faint">
                      自定义
                    </span>
                  )}
                  {install && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px]",
                        install.status === "enabled"
                          ? "bg-accent-soft text-accent"
                          : "border border-line text-faint",
                      )}
                    >
                      {install.status === "enabled" ? "已启用" : "已停用"}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                  {pack.description}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pack.tags.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-faint"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent sm:flex">
              <Puzzle size={20} />
            </span>
          </div>

          {message && <p className="mt-4 text-[11.5px] text-accent">{message}</p>}
          {error && <p className="mt-4 text-[11.5px] text-danger">{error}</p>}

          <div className="mt-5 flex flex-wrap items-center gap-1.5">
            {canManage && !install && (
              <button
                type="button"
                onClick={() => void action("install")}
                disabled={busy}
                className="lm-btn-accent h-8 rounded-[var(--lm-radius-control)] px-3 text-[12px] disabled:opacity-50"
              >
                安装
              </button>
            )}
            {canManage && install && install.status === "enabled" && (outdated || incomplete) && (
              <button
                type="button"
                onClick={() => void action(outdated ? "upgrade" : "repair")}
                disabled={busy}
                className="lm-btn-accent h-8 rounded-[var(--lm-radius-control)] px-3 text-[12px] disabled:opacity-50"
              >
                {outdated ? "升级" : "修复"}
              </button>
            )}
            {canManage && install && (
              <button
                type="button"
                onClick={() => void toggle()}
                disabled={busy}
                className="h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                {install.status === "enabled" ? "停用" : "启用"}
              </button>
            )}
            {canManage && install && (
              <button
                type="button"
                onClick={() => void uninstall()}
                disabled={busy}
                className="h-8 rounded-[var(--lm-radius-control)] border border-danger/30 px-3 text-[12px] text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
              >
                卸载
              </button>
            )}
            {canManage && pack.custom && (importing ? (
              <span className="inline-flex h-8 items-center rounded-[var(--lm-radius-control)] border border-line px-3 text-[12px] text-faint">
                更新中…
              </span>
            ) : (
              <label className="inline-flex h-8 cursor-pointer items-center rounded-[var(--lm-radius-control)] border border-line px-3 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink">
                更新模板包
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void importFile(file);
                  }}
                />
              </label>
            ))}
            {canManage && pack.custom && !install && (
              <button
                type="button"
                onClick={() => void removePack()}
                disabled={busy}
                className="h-8 rounded-[var(--lm-radius-control)] border border-danger/30 px-3 text-[12px] text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
              >
                删除
              </button>
            )}
            {canManage && (
              <a
                href={`/api/market/export?packId=${encodeURIComponent(pack.id)}`}
                download
                className="inline-flex h-8 items-center rounded-[var(--lm-radius-control)] border border-line px-3 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                导出 JSON
              </a>
            )}
            {!canManage && (
              <span className="text-[11.5px] text-faint">
                当前账号可以浏览模板包，安装与管理仅限管理员。
              </span>
            )}
          </div>

          <p className="mt-4 text-[11.5px] text-faint">
            {install
              ? install.status === "enabled"
                ? outdated
                  ? `已安装 v${install.version}，可升级到 v${pack.version}`
                  : incomplete
                    ? `模板缺失（${install.templateCount}/${pack.pages.length}），可修复`
                    : `已提供 ${install.templateCount} 个模板，可在「新建页面 · 我的模板」中使用`
                : "已停用，模板入口已移除"
              : `包含 ${pack.pages.length} 个页面模板`}
          </p>

          <div className="mt-6 grid gap-3 lg:grid-cols-2">
            {pack.pages.map((page) => (
              <section
                key={page.name}
                className="rounded-[var(--lm-radius-card)] border border-line p-4"
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-[16px]">{page.icon}</span>
                  <div className="min-w-0">
                    <p className="text-[13px] text-ink">{page.name}</p>
                    <p className="text-[11.5px] text-faint">{page.description}</p>
                  </div>
                </div>
                {page.outline.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-line pt-2.5">
                    {page.outline.map((line, index) => (
                      <li
                        key={`${page.name}-${index}`}
                        className="flex items-start gap-1.5 text-[11.5px] text-muted"
                      >
                        <span className="mt-[3px] h-1 w-1 shrink-0 rounded-full bg-faint" />
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <div className="mt-5 rounded-[var(--lm-radius-card)] border border-line bg-surface px-4 py-3 text-[11.5px] leading-relaxed text-muted">
            <span className="font-medium text-ink">安全边界</span>
            <span className="ml-1.5">
              市场只分发声明式页面模板，不执行第三方代码、不加载远程脚本。安装后模板出现在「新建页面 · 我的模板」；停用或卸载只移除模板入口，不会删除已经创建的页面。
            </span>
          </div>
        </>
      )}
    </div>
  );
}
