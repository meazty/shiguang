import { describe, expect, it } from "vitest";
import { buildPageGraph } from "@/lib/graph";
import { layoutGraph } from "@/lib/graph-layout";
import type { Page } from "@/lib/types";

function page(id: string, title: string): Page {
  return {
    workspaceId: "ws-1",
    id,
    parentId: null,
    title,
    icon: null,
    cover: null,
    coverY: 50,
    position: "0001",
    pinned: false,
    tags: [],
    locked: false,
    lockHint: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    archivedAt: null,
  };
}

describe("buildPageGraph", () => {
  it("returns an empty graph when there are no pages", () => {
    expect(buildPageGraph([], [])).toEqual({
      nodes: [],
      edges: [],
      stats: { pages: 0, links: 0, isolated: 0 },
    });
  });

  it("keeps valid links and drops dangling, self and duplicate ones", () => {
    const pages = [page("a", "Alpha"), page("b", "Beta"), page("c", "Gamma")];
    const graph = buildPageGraph(pages, [
      { source_id: "a", target_id: "b" },
      { source_id: "a", target_id: "b" },
      { source_id: "a", target_id: "a" },
      { source_id: "a", target_id: "missing" },
      { source_id: "b", target_id: "c" },
    ]);

    expect(graph.edges).toEqual([
      { source: "a", target: "b" },
      { source: "b", target: "c" },
    ]);
    expect(graph.nodes.map((node) => node.id)).toEqual(["a", "b", "c"]);
    expect(graph.nodes.find((node) => node.id === "a")?.degree).toBe(1);
    expect(graph.nodes.find((node) => node.id === "b")?.degree).toBe(2);
    expect(graph.nodes.find((node) => node.id === "c")?.degree).toBe(1);
    expect(graph.stats).toEqual({ pages: 3, links: 2, isolated: 0 });
  });

  it("sorts nodes by title for stable rendering", () => {
    const graph = buildPageGraph(
      [page("c", "Gamma"), page("a", "Alpha"), page("b", "Beta")],
      [],
    );
    expect(graph.nodes.map((node) => node.title)).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
    ]);
    expect(graph.stats.isolated).toBe(3);
  });
});

describe("layoutGraph", () => {
  it("centers a single node", () => {
    const positions = layoutGraph([{ id: "only" }], [], 800, 600);
    expect(positions.only).toEqual({ x: 400, y: 300 });
  });

  it("keeps every node inside the canvas and is deterministic", () => {
    const nodes = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const edges = [
      { source: "a", target: "b" },
      { source: "b", target: "c" },
    ];
    const first = layoutGraph(nodes, edges, 800, 600);
    const second = layoutGraph(nodes, edges, 800, 600);
    expect(first).toEqual(second);
    for (const point of Object.values(first)) {
      expect(point.x).toBeGreaterThanOrEqual(24);
      expect(point.x).toBeLessThanOrEqual(776);
      expect(point.y).toBeGreaterThanOrEqual(24);
      expect(point.y).toBeLessThanOrEqual(576);
    }
    expect(first.a).not.toEqual(first.b);
  });

  it("returns nothing for an empty graph", () => {
    expect(layoutGraph([], [], 800, 600)).toEqual({});
  });
});
