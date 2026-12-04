"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MagnifyingGlass,
  ShareNetwork,
  X,
} from "@/components/ui/icons";
import { Checkbox } from "@/components/ui/checkbox";
import { PageIcon } from "@/components/page-icon";
import { layoutGraph, type GraphPoint } from "@/lib/graph-layout";
import type { GraphNode, PageGraph } from "@/lib/graph";
import { cn, relativeTime } from "@/lib/utils";

type View = { x: number; y: number; k: number };
type DragState = {
  id: string;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  moved: boolean;
};

export function GraphView() {
  const router = useRouter();
  const [graph, setGraph] = useState<PageGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [showIsolated, setShowIsolated] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [size, setSize] = useState({ width: 960, height: 560 });
  const [positions, setPositions] = useState<Record<string, GraphPoint>>({});
  const [layoutSeed, setLayoutSeed] = useState(0);
  const [reloadSeed, setReloadSeed] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const response = await fetch("/api/graph");
        const data = (await response.json()) as PageGraph & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "图谱加载失败");
        if (cancelled) return;
        setGraph({
          nodes: data.nodes ?? [],
          edges: data.edges ?? [],
          stats: data.stats ?? { pages: 0, links: 0, isolated: 0 },
        });
      } catch (cause) {
        if (!cancelled) setError((cause as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadSeed]);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const update = () =>
      setSize({
        width: Math.max(320, element.clientWidth),
        height: Math.max(320, element.clientHeight),
      });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const visible = useMemo(() => {
    const nodes = (graph?.nodes ?? []).filter(
      (node) => showIsolated || node.degree > 0,
    );
    const ids = new Set(nodes.map((node) => node.id));
    const edges = (graph?.edges ?? []).filter(
      (edge) => ids.has(edge.source) && ids.has(edge.target),
    );
    return { nodes, edges };
  }, [graph, showIsolated]);

  useEffect(() => {
    if (visible.nodes.length === 0) {
      setPositions({});
      return;
    }
    setPositions(
      layoutGraph(visible.nodes, visible.edges, size.width, size.height),
    );
  }, [visible, size.width, size.height, layoutSeed]);

  useEffect(() => {
    if (
      selected &&
      !visible.nodes.some((node) => node.id === selected)
    ) {
      setSelected(null);
    }
  }, [visible, selected]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * 0.0015);
      setView((current) => {
        const k = Math.min(3, Math.max(0.35, current.k * factor));
        const px = event.clientX - rect.left;
        const py = event.clientY - rect.top;
        const wx = (px - current.x) / current.k;
        const wy = (py - current.y) / current.k;
        return { k, x: px - wx * k, y: py - wy * k };
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [loading]);

  const adjacency = useMemo(() => {
    const map = new Map<string, { out: Set<string>; in: Set<string> }>();
    for (const node of graph?.nodes ?? []) {
      map.set(node.id, { out: new Set(), in: new Set() });
    }
    for (const edge of graph?.edges ?? []) {
      map.get(edge.source)?.out.add(edge.target);
      map.get(edge.target)?.in.add(edge.source);
    }
    return map;
  }, [graph]);

  const visibleIds = useMemo(
    () => new Set(visible.nodes.map((node) => node.id)),
    [visible.nodes],
  );
  const nodeById = useMemo(
    () => new Map((graph?.nodes ?? []).map((node) => [node.id, node])),
    [graph],
  );
  const selectedNode = selected ? nodeById.get(selected) ?? null : null;
  const related = useMemo(() => {
    if (!selected) return [] as Array<{ node: GraphNode; outbound: boolean }>;
    const entry = adjacency.get(selected);
    if (!entry) return [];
    const rows: Array<{ node: GraphNode; outbound: boolean }> = [];
    for (const id of entry.out) {
      const node = nodeById.get(id);
      if (node && visibleIds.has(id)) rows.push({ node, outbound: true });
    }
    for (const id of entry.in) {
      const node = nodeById.get(id);
      if (node && visibleIds.has(id)) rows.push({ node, outbound: false });
    }
    return rows.slice(0, 24);
  }, [selected, adjacency, nodeById, visibleIds]);

  const normalizedQuery = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!normalizedQuery) return null;
    const set = new Set<string>();
    for (const node of visible.nodes) {
      const title = node.title.trim().toLowerCase();
      if (
        title.includes(normalizedQuery) ||
        node.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))
      ) {
        set.add(node.id);
      }
    }
    return set;
  }, [visible.nodes, normalizedQuery]);

  const activeIds = useMemo(() => {
    const ids = new Set<string>();
    const focus = hovered ?? selected;
    if (!focus) return ids;
    ids.add(focus);
    const entry = adjacency.get(focus);
    entry?.out.forEach((id) => ids.add(id));
    entry?.in.forEach((id) => ids.add(id));
    return ids;
  }, [hovered, selected, adjacency]);

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:px-10 md:py-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        返回首页
      </Link>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] tracking-wide text-faint">知识整理</p>
          <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
            知识图谱
          </h1>
          <p className="mt-1.5 text-[12.5px] text-faint">
            {loading
              ? "正在构建图谱…"
              : graph
                ? `${graph.stats.pages} 个页面 · ${graph.stats.links} 条链接 · ${graph.stats.isolated} 个孤立页面`
                : "页面之间的引用关系"}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
          <ShareNetwork size={20} />
        </span>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="relative flex h-9 min-w-[180px] flex-1 items-center md:max-w-[320px]">
          <MagnifyingGlass
            size={15}
            className="pointer-events-none absolute left-2.5 text-faint"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索页面或标签"
            aria-label="搜索图谱"
            className="h-9 w-full rounded-[var(--lm-radius-control)] border border-line bg-canvas pl-8 pr-8 text-[13px] outline-none transition-colors placeholder:text-faint focus:border-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="清空搜索"
              className="absolute right-2 flex h-5 w-5 items-center justify-center rounded text-faint hover:text-ink"
            >
              <X size={13} />
            </button>
          )}
        </label>

        <div className="flex h-9 items-center gap-2 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[12.5px] text-muted">
          <Checkbox
            checked={showIsolated}
            onChange={() => setShowIsolated((current) => !current)}
            label="显示孤立页面"
          />
          显示孤立页面
        </div>

        <button
          type="button"
          onClick={() => {
            setView({ x: 0, y: 0, k: 1 });
            setLayoutSeed((current) => current + 1);
          }}
          className="h-9 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          重新布局
        </button>

        <span className="text-[11.5px] text-faint">
          拖动节点 · 滚轮缩放 · 点击查看关联
        </span>
      </div>

      {error ? (
        <div className="mt-5 rounded-lg border border-dashed border-line-strong px-6 py-14 text-center">
          <p className="text-[14px] text-muted">{error}</p>
          <button
            type="button"
            onClick={() => setReloadSeed((current) => current + 1)}
            className="mt-3 h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted hover:bg-hover hover:text-ink"
          >
            重试
          </button>
        </div>
      ) : loading ? (
        <div className="mt-5 h-[clamp(420px,62vh,680px)] animate-pulse rounded-xl border border-line bg-surface/70" />
      ) : (graph?.nodes.length ?? 0) === 0 ? (
        <div className="mt-5 rounded-lg border border-dashed border-line-strong px-6 py-16 text-center">
          <p className="text-[14px] text-muted">还没有可以展示的页面</p>
          <p className="mt-1 text-[12px] text-faint">
            新建页面并用「链接到页面」或 [[页面标题]] 互相引用，关系会出现在这里。
          </p>
        </div>
      ) : (
        <div
          ref={wrapRef}
          className="graph-wrap relative mt-5 h-[clamp(420px,62vh,680px)] overflow-hidden rounded-xl border border-line bg-canvas"
        >
          {visible.nodes.length === 0 ? (
            <div className="flex h-full items-center justify-center px-6 text-center">
              <p className="text-[13px] text-faint">
                当前过滤条件下没有节点，勾选「显示孤立页面」可查看全部。
              </p>
            </div>
          ) : (
            <svg
              ref={svgRef}
              width="100%"
              height="100%"
              className="graph-canvas h-full w-full"
              onPointerDown={(event) => {
                if (event.target !== svgRef.current) return;
                panRef.current = {
                  startX: event.clientX,
                  startY: event.clientY,
                  originX: view.x,
                  originY: view.y,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const pan = panRef.current;
                if (!pan) return;
                setView((current) => ({
                  ...current,
                  x: pan.originX + (event.clientX - pan.startX),
                  y: pan.originY + (event.clientY - pan.startY),
                }));
              }}
              onPointerUp={() => {
                panRef.current = null;
              }}
              onPointerCancel={() => {
                panRef.current = null;
              }}
              onClick={(event) => {
                if (event.target === svgRef.current) setSelected(null);
              }}
            >
              <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                {visible.edges.map((edge) => {
                  const from = positions[edge.source];
                  const to = positions[edge.target];
                  if (!from || !to) return null;
                  const active =
                    activeIds.has(edge.source) && activeIds.has(edge.target);
                  const dim = activeIds.size > 0 && !active;
                  return (
                    <line
                      key={`${edge.source}-${edge.target}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      className="graph-edge"
                      data-active={active ? "true" : undefined}
                      data-dim={dim ? "true" : undefined}
                    />
                  );
                })}

                {visible.nodes.map((node) => {
                  const point = positions[node.id];
                  if (!point) return null;
                  const radius = 6 + Math.min(14, Math.sqrt(node.degree) * 4.2);
                  const isSelected = selected === node.id;
                  const isActive = activeIds.has(node.id);
                  const dim =
                    (activeIds.size > 0 && !isActive) ||
                    (matches !== null && !matches.has(node.id));
                  const showLabel =
                    visible.nodes.length <= 160 ||
                    isSelected ||
                    isActive ||
                    (matches?.has(node.id) ?? false) ||
                    normalizedQuery.length > 0;
                  const label = truncate(node.title.trim() || "未命名", 14);
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${point.x} ${point.y})`}
                      className="graph-node"
                      data-graph-node={node.id}
                      data-active={isSelected ? "true" : undefined}
                      data-dim={dim ? "true" : undefined}
                      role="button"
                      tabIndex={0}
                      aria-label={node.title.trim() || "未命名"}
                      onPointerEnter={() => setHovered(node.id)}
                      onPointerLeave={() =>
                        setHovered((current) =>
                          current === node.id ? null : current,
                        )
                      }
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        const origin = positions[node.id];
                        if (!origin) return;
                        dragRef.current = {
                          id: node.id,
                          startX: event.clientX,
                          startY: event.clientY,
                          originX: origin.x,
                          originY: origin.y,
                          moved: false,
                        };
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => {
                        const drag = dragRef.current;
                        if (!drag || drag.id !== node.id) return;
                        const dx = (event.clientX - drag.startX) / view.k;
                        const dy = (event.clientY - drag.startY) / view.k;
                        if (Math.hypot(dx, dy) > 2) drag.moved = true;
                        setPositions((current) => ({
                          ...current,
                          [node.id]: {
                            x: drag.originX + dx,
                            y: drag.originY + dy,
                          },
                        }));
                      }}
                      onPointerUp={(event) => {
                        const drag = dragRef.current;
                        dragRef.current = null;
                        event.currentTarget.releasePointerCapture?.(
                          event.pointerId,
                        );
                        if (drag && drag.id === node.id && !drag.moved) {
                          setSelected(node.id);
                        }
                      }}
                      onDoubleClick={() => router.push(`/p/${node.id}`)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelected(node.id);
                        }
                      }}
                    >
                      <circle r={radius} />
                      <circle r={2} className="graph-node-dot" />
                      {showLabel && (
                        <text
                          y={radius + 13}
                          textAnchor="middle"
                          className="graph-node-label"
                        >
                          {label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {selectedNode && (
            <aside className="graph-panel absolute right-3 top-3 bottom-3 flex w-[min(300px,calc(100%-24px))] flex-col overflow-hidden rounded-lg border border-line bg-canvas/95 shadow-[var(--lm-shadow-soft)] backdrop-blur">
              <div className="flex items-start gap-2 border-b border-line px-3 py-2.5">
                <PageIcon
                  icon={selectedNode.icon}
                  size={16}
                  className="mt-0.5 text-faint"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">
                    {selectedNode.title.trim() || "未命名"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-faint">
                    {selectedNode.degree} 条关联 · 更新于{" "}
                    {relativeTime(selectedNode.updatedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="关闭详情"
                  className="flex h-6 w-6 items-center justify-center rounded text-faint hover:bg-hover hover:text-ink"
                >
                  <X size={14} />
                </button>
              </div>

              {selectedNode.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 border-b border-line px-3 py-2">
                  {selectedNode.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-line px-1.5 py-0.5 text-[10.5px] text-faint"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
                {related.length === 0 ? (
                  <p className="px-1 py-6 text-center text-[12px] text-faint">
                    这个页面还没有与其他页面互相引用
                  </p>
                ) : (
                  related.map(({ node, outbound }) => (
                    <button
                      key={`${outbound ? "out" : "in"}-${node.id}`}
                      type="button"
                      onClick={() => setSelected(node.id)}
                      className="flex w-full items-center gap-2 rounded-[var(--lm-radius-control)] px-1.5 py-1.5 text-left transition-colors hover:bg-hover"
                    >
                      <span className="w-8 shrink-0 text-[10px] text-faint">
                        {outbound ? "链向" : "来自"}
                      </span>
                      <PageIcon
                        icon={node.icon}
                        size={14}
                        className="shrink-0 text-faint"
                      />
                      <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">
                        {node.title.trim() || "未命名"}
                      </span>
                    </button>
                  ))
                )}
              </div>

              <div className="border-t border-line p-2">
                <Link
                  href={`/p/${selectedNode.id}`}
                  className="flex h-8 items-center justify-center rounded-[var(--lm-radius-control)] bg-accent px-3 text-[12.5px] font-medium lm-on-accent transition-opacity hover:opacity-90"
                >
                  打开页面
                </Link>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

function truncate(value: string, length: number) {
  return value.length > length ? `${value.slice(0, length)}…` : value;
}
