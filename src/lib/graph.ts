import type { Account } from "@/lib/accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { visiblePagesAsync } from "@/lib/isolation";
import type { Page } from "@/lib/types";

export type GraphNode = {
  id: string;
  title: string;
  icon: string | null;
  parentId: string | null;
  workspaceId: string | null;
  tags: string[];
  updatedAt: string;
  degree: number;
};

export type GraphEdge = {
  source: string;
  target: string;
};

export type PageGraph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: { pages: number; links: number; isolated: number };
};

type LinkRow = { source_id?: unknown; target_id?: unknown };

export function buildPageGraph(
  pages: Page[],
  links: Array<{ source_id: string; target_id: string }>,
): PageGraph {
  const byId = new Map(pages.map((page) => [page.id, page]));
  const degree = new Map<string, number>();
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();

  for (const link of links) {
    const source = String(link.source_id);
    const target = String(link.target_id);
    if (source === target || !byId.has(source) || !byId.has(target)) continue;
    const key = `${source}\u0000${target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ source, target });
    degree.set(source, (degree.get(source) ?? 0) + 1);
    degree.set(target, (degree.get(target) ?? 0) + 1);
  }

  const nodes = pages
    .map((page) => ({
      id: page.id,
      title: page.title,
      icon: page.icon,
      parentId: page.parentId,
      workspaceId: page.workspaceId,
      tags: page.tags,
      updatedAt: page.updatedAt,
      degree: degree.get(page.id) ?? 0,
    }))
    .sort(
      (a, b) =>
        a.title.localeCompare(b.title, "zh-CN") || a.id.localeCompare(b.id),
    );

  return {
    nodes,
    edges,
    stats: {
      pages: nodes.length,
      links: edges.length,
      isolated: nodes.filter((node) => node.degree === 0).length,
    },
  };
}

const CHUNK = 400;

export async function asyncBuildPageGraph(account: Account): Promise<PageGraph> {
  const pages = await visiblePagesAsync(account);
  if (pages.length === 0) return buildPageGraph([], []);

  const ids = new Set(pages.map((page) => page.id));
  const idsList = [...ids];
  const db = getAsyncDbAdapter();
  const links: Array<{ source_id: string; target_id: string }> = [];

  for (let offset = 0; offset < idsList.length; offset += CHUNK) {
    const chunk = idsList.slice(offset, offset + CHUNK);
    const placeholders = chunk.map(() => "?").join(", ");
    const rows = await db.all<LinkRow>(
      `SELECT source_id, target_id FROM page_links WHERE source_id IN (${placeholders})`,
      chunk,
    );
    for (const row of rows) {
      const source = String(row.source_id ?? "");
      const target = String(row.target_id ?? "");
      if (ids.has(source) && ids.has(target)) {
        links.push({ source_id: source, target_id: target });
      }
    }
  }

  return buildPageGraph(pages, links);
}
