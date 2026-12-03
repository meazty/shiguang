"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Puzzle, Search } from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import type { MarketPackView } from "@/lib/market";
import { cn } from "@/lib/utils";

type Install = MarketPackView["install"];
type Sort = "default" | "name" | "installed";

const PAGE_SIZE = 6;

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

export function MarketView() {
  const confirm = useConfirm();
  const [packs, setPacks] = useState<MarketPackView[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("default");
  const [page, setPage] = useState(1);
  const fileRef = useRef<HTMLInputElement>(null);

  const tags = useMemo(
    () => [...new Set(packs.flatMap((pack) => pack.tags))],
    [packs],
  );
  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return packs.filter((pack) => {
      if (tag && !pack.tags.includes(tag)) return false;
      if (!keyword) return true;
      return [
        pack.name,
        pack.description,
        pack.version,
        ...pack.tags,
        ...pack.pages.map((page) => `${page.name} ${page.description}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    });
  }, [packs, query, tag]);
  const sorted = useMemo(() => {
    if (sort === "default") return filtered;
    return [...filtered].sort((a, b) => {
      if (sort === "installed") {
        const delta = Number(Boolean(b.install)) - Number(Boolean(a.install));
        if (delta !== 0) return delta;
      }
      return a.name.localeCompare(b.name, "zh-CN");
    });
  }, [filtered, sort]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = sorted.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  useEffect(() => {
    setPage(1);
  }, [query, tag, sort]);

  async function load() {
    try {
      const response = await fetch("/api/market");
      const data = (await response.json()) as {
        packs?: MarketPackView[];
        canManage?: boolean;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "加载失败");
      setPacks(data.packs ?? []);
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
  }, []);

  async function run(
    pack: MarketPackView,
    path: string,
    method: string,
    body?: unknown,
    done = "操作完成",
  ) {
    if (busy) return;
    setBusy(pack.id);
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
      await load();
      setMessage(`${pack.name}：${done}`);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function installPack(pack: MarketPackView) {
    return run(
      pack,
      "/api/market/install",
      "POST",
      { packId: pack.id, action: "install" },
      "已安装，可在新建页面的「我的模板」中使用",
    );
  }

  function upgrade(pack: MarketPackView) {
    return run(
      pack,
      "/api/market/install",
      "POST",
      { packId: pack.id, action: "upgrade" },
      `已升级到 v${pack.version}`,
    );
  }

  function repair(pack: MarketPackView) {
    return run(
      pack,
      "/api/market/install",
      "POST",
      { packId: pack.id, action: "repair" },
      "模板已修复",
    );
  }

  function toggle(pack: MarketPackView, install: Install) {
    if (!install) return;
    const enabled = install.status !== "enabled";
    return run(
      pack,
      `/api/market/${pack.id}/status`,
      "POST",
      { enabled },
      enabled ? "已启用" : "已停用，模板入口已移除",
    );
  }

  async function uninstall(pack: MarketPackView) {
    const ok = await confirm({
      title: "卸载模板包",
      description: `卸载「${pack.name}」会移除它提供的模板入口，已经创建的页面不受影响。`,
      confirmLabel: "卸载",
      danger: true,
    });
    if (!ok) return;
    await run(pack, `/api/market/${pack.id}`, "DELETE", undefined, "已卸载");
  }

  async function removePack(pack: MarketPackView) {
    const ok = await confirm({
      title: "删除模板包",
      description: `从市场删除「${pack.name}」后需要重新导入才能再次安装。`,
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    await run(
      pack,
      `/api/market/packs/${pack.id}`,
      "DELETE",
      undefined,
      "已从市场删除",
    );
  }

  async function importFile(file: File) {
    if (importing) return;
    setImporting(true);
    setMessage(null);
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const ids = filePacks(parsed)
        .map((pack) => pack.id)
        .filter((id): id is string => typeof id === "string");
      const duplicates = packs.filter(
        (pack) => pack.custom && ids.includes(pack.id),
      );
      if (duplicates.length > 0) {
        const ok = await confirm({
          title: "覆盖已有模板包",
          description: `「${duplicates.map((pack) => pack.name).join("、")}」已存在，导入会覆盖其内容；已安装的模板需在详情页升级后更新。`,
          confirmLabel: "覆盖导入",
          danger: true,
        });
        if (!ok) return;
      }
      const response = await fetch("/api/market/packs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pack: parsed }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        pack?: { name?: string };
        packs?: Array<{ name?: string }>;
        overwritten?: string[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "导入失败");
      await load();
      const count = data.packs?.length ?? 1;
      const name = data.pack?.name ?? file.name;
      setMessage(
        count > 1
          ? data.overwritten?.length
            ? `已覆盖导入 ${count} 个模板包`
            : `已导入 ${count} 个模板包`
          : data.overwritten?.length
            ? `已覆盖模板包「${name}」`
            : `已导入模板包「${name}」`,
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="page-shell mx-auto w-full px-6 py-10 md:px-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        返回首页
      </Link>

      <div className="mt-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-[12px] tracking-wide text-faint">扩展</p>
          <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
            模板市场
          </h1>
          <p className="mt-1.5 text-[12.5px] text-faint">
            {loading
              ? "正在加载模板包…"
              : `${packs.length} 个声明式模板包`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <a
              href="/api/market/export"
              download
              className="inline-flex h-8 items-center rounded-[var(--lm-radius-control)] border border-line px-3 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              导出全部
            </a>
          )}
          {canManage && (
            <label
              className={cn(
                "inline-flex h-8 cursor-pointer items-center rounded-[var(--lm-radius-control)] border border-line px-3 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink",
                importing && "pointer-events-none opacity-50",
              )}
            >
              {importing ? "导入中…" : "导入模板包"}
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
          )}
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Puzzle size={20} />
          </span>
        </div>
      </div>

      <div className="mt-5 rounded-[var(--lm-radius-card)] border border-line bg-surface px-4 py-3 text-[12px] leading-relaxed text-muted">
        <span className="font-medium text-ink">安全边界</span>
        <span className="ml-1.5">
          市场只提供声明式页面模板，不执行第三方代码、不注入远程脚本。支持导出与导入 JSON 模板包，导出文件可直接分享给其他拾光实例；安装后模板出现在「新建页面 · 我的模板」中，停用或卸载只移除模板入口，不会删除已经创建的页面。
        </span>
      </div>

      {message && <p className="mt-4 text-[11.5px] text-accent">{message}</p>}
      {error && <p className="mt-4 text-[11.5px] text-danger">{error}</p>}
      {!loading && !canManage && (
        <p className="mt-4 text-[11.5px] text-faint">
          当前账号可以浏览市场，安装与管理模板包仅限管理员。
        </p>
      )}

      {!loading && (
        <div className="mt-5 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full max-w-sm">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索模板包、页面或标签"
                className="h-8 w-full rounded-[var(--lm-radius-control)] border border-line bg-surface pl-8 pr-2.5 text-[12px] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent"
              />
            </div>
            <select
              aria-label="排序方式"
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="h-8 rounded-[var(--lm-radius-control)] border border-line bg-surface px-2 text-[11.5px] text-muted outline-none transition-colors focus:border-accent"
            >
              <option value="default">默认排序</option>
              <option value="name">按名称</option>
              <option value="installed">已安装优先</option>
            </select>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTag(null)}
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] transition-colors",
                  tag === null
                    ? "bg-accent-soft text-accent"
                    : "border border-line text-faint hover:text-ink",
                )}
              >
                全部
              </button>
              {tags.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTag(tag === item ? null : item)}
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10.5px] transition-colors",
                    tag === item
                      ? "bg-accent-soft text-accent"
                      : "border border-line text-faint hover:text-ink",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid gap-3 lg:grid-cols-2">
          {[0, 1].map((index) => (
            <div
              key={index}
              className="h-[220px] animate-pulse rounded-[var(--lm-radius-card)] border border-line bg-surface/60"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-6 text-[12px] text-faint">
          没有匹配的模板包，试试其他关键词或标签。
        </p>
      ) : (
        <div className="mt-6 grid gap-3 lg:grid-cols-2">
          {visible.map((pack) => {
            const install = pack.install;
            const enabled = install?.status === "enabled";
            const outdated = Boolean(install && install.version !== pack.version);
            const incomplete = Boolean(
              install && install.templateCount !== pack.pages.length,
            );
            return (
              <article
                key={pack.id}
                className="flex flex-col rounded-[var(--lm-radius-card)] border border-line"
              >
                <div className="flex items-start gap-3 p-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--lm-radius-card)] bg-surface text-[22px]">
                    {pack.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15px] font-semibold text-ink">
                        {pack.name}
                      </h2>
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
                            enabled
                              ? "bg-accent-soft text-accent"
                              : "border border-line text-faint",
                          )}
                        >
                          {enabled ? "已启用" : "已停用"}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                      {pack.description}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {pack.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-faint"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-line">
                  {pack.pages.map((page) => (
                    <div
                      key={page.name}
                      className="flex items-start gap-2.5 border-b border-line px-4 py-2 last:border-0"
                    >
                      <span className="mt-0.5 text-[14px]">{page.icon}</span>
                      <div className="min-w-0">
                        <p className="text-[12.5px] text-ink">{page.name}</p>
                        <p className="text-[11px] text-faint">
                          {page.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <span className="text-[10.5px] text-faint">
                    {install
                      ? enabled
                        ? outdated
                          ? `已安装 v${install.version}，可升级到 v${pack.version}`
                          : incomplete
                            ? `模板缺失（${install.templateCount}/${pack.pages.length}），可修复`
                            : `提供 ${install.templateCount} 个模板`
                        : "已停用，模板入口已移除"
                      : `包含 ${pack.pages.length} 个页面模板`}
                  </span>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Link
                      href={`/market/${encodeURIComponent(pack.id)}`}
                      className="inline-flex h-7 items-center rounded-[var(--lm-radius-control)] border border-line px-3 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
                    >
                      详情
                    </Link>
                    {!install && (
                      <button
                        type="button"
                        onClick={() => void installPack(pack)}
                        disabled={!canManage || busy === pack.id}
                        className="lm-btn-accent h-7 rounded-[var(--lm-radius-control)] px-3 text-[11.5px] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        安装
                      </button>
                    )}
                    {install && enabled && (outdated || incomplete) && (
                      <button
                        type="button"
                        onClick={() =>
                          void (outdated ? upgrade(pack) : repair(pack))
                        }
                        disabled={!canManage || busy === pack.id}
                        className="lm-btn-accent h-7 rounded-[var(--lm-radius-control)] px-3 text-[11.5px] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {outdated ? "升级" : "修复"}
                      </button>
                    )}
                    {install && (
                      <button
                        type="button"
                        onClick={() => void toggle(pack, install)}
                        disabled={!canManage || busy === pack.id}
                        className={cn(
                          "h-7 rounded-[var(--lm-radius-control)] px-3 text-[11.5px] disabled:cursor-not-allowed disabled:opacity-50",
                          enabled
                            ? "border border-line text-muted transition-colors hover:bg-hover hover:text-ink"
                            : "lm-btn-accent",
                        )}
                      >
                        {enabled ? "停用" : "启用"}
                      </button>
                    )}
                    {install && (
                      <button
                        type="button"
                        onClick={() => void uninstall(pack)}
                        disabled={!canManage || busy === pack.id}
                        className="h-7 rounded-[var(--lm-radius-control)] border border-danger/30 px-3 text-[11.5px] text-danger transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        卸载
                      </button>
                    )}
                    {pack.custom && !install && (
                      <button
                        type="button"
                        onClick={() => void removePack(pack)}
                        disabled={!canManage || busy === pack.id}
                        className="h-7 rounded-[var(--lm-radius-control)] border border-danger/30 px-3 text-[11.5px] text-danger transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        删除
                      </button>
                    )}
                    {canManage && (
                      <a
                        href={`/api/market/export?packId=${encodeURIComponent(pack.id)}`}
                        download
                        className="inline-flex h-7 items-center rounded-[var(--lm-radius-control)] border border-line px-3 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
                      >
                        导出
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && pageCount > 1 && (
        <div className="mt-5 flex items-center justify-end gap-2 text-[11.5px] text-faint">
          <span>
            第 {currentPage} / {pageCount} 页
          </span>
          <button
            type="button"
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-muted transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            上一页
          </button>
          <button
            type="button"
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage >= pageCount}
            className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-muted transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}
