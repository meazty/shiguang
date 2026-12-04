import { describe, expect, it } from "vitest";
import {
  findMarketPack,
  MarketError,
  marketPacks,
  pageOutline,
  parseMarketPack,
  parseMarketPackFile,
  type MarketPack,
} from "@/lib/market";
import { bullet, heading, paragraph, templateBlocks } from "@/lib/templates";

function collectIds(blocks: unknown[]): string[] {
  return blocks.flatMap((raw) => {
    const block = raw as { id?: string; children?: unknown[] };
    return [block.id ?? "", ...collectIds(block.children ?? [])];
  });
}

describe("market catalog", () => {
  it("ships unique, versioned packs", () => {
    const packs = marketPacks();
    expect(packs.length).toBeGreaterThanOrEqual(3);
    expect(new Set(packs.map((pack) => pack.id)).size).toBe(packs.length);
    for (const pack of packs) {
      expect(pack.name.trim()).not.toBe("");
      expect(pack.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(pack.description.length).toBeLessThanOrEqual(120);
      expect(pack.tags.length).toBeGreaterThan(0);
    }
  });

  it("gives every pack two or more uniquely named pages", () => {
    for (const pack of marketPacks()) {
      expect(pack.pages.length).toBeGreaterThanOrEqual(2);
      const names = pack.pages.map((page) => page.name);
      expect(new Set(names).size).toBe(names.length);
      for (const page of pack.pages) {
        expect(page.title.trim()).not.toBe("");
        expect(page.description.trim()).not.toBe("");
        expect(page.blocks.length).toBeGreaterThan(0);
        const summary = `${pack.name} · ${page.description}`;
        expect(summary.length).toBeLessThanOrEqual(120);
      }
    }
  });

  it("turns pack pages into independent block trees", () => {
    for (const pack of marketPacks()) {
      for (const page of pack.pages) {
        const first = templateBlocks(page) as Array<Record<string, unknown>>;
        const second = templateBlocks(page) as Array<Record<string, unknown>>;
        const firstIds = collectIds(first).filter(Boolean);
        const secondIds = collectIds(second).filter(Boolean);
        expect(firstIds.length).toBeGreaterThan(0);
        expect(firstIds.every((id) => id.length > 0)).toBe(true);
        expect(firstIds).not.toEqual(secondIds);
        expect(JSON.stringify(first).length).toBeLessThan(2_000_000);
      }
    }
  });

  it("looks up packs by id", () => {
    const pack: MarketPack = marketPacks()[0];
    expect(findMarketPack(pack.id)?.name).toBe(pack.name);
    expect(findMarketPack("missing-pack")).toBeNull();
  });
});

describe("market pack import", () => {
  it("normalizes a minimal pack", () => {
    const pack = parseMarketPack({
      id: "my-pack",
      name: "我的模板包",
      pages: [{ name: "首页", blocks: [] }],
    });
    expect(pack.version).toBe("1.0.0");
    expect(pack.icon).toBe("📦");
    expect(pack.tags).toEqual([]);
    expect(pack.pages[0]?.title).toBe("首页");
    expect(pack.pages[0]?.icon).toBe("📄");
  });

  it("rejects invalid ids, names and pages", () => {
    const page = { name: "首页", blocks: [] };
    expect(() =>
      parseMarketPack({ id: "Bad ID", name: "x", pages: [page] }),
    ).toThrow(MarketError);
    expect(() =>
      parseMarketPack({ id: "my-pack", name: "", pages: [page] }),
    ).toThrow(MarketError);
    expect(() =>
      parseMarketPack({ id: "my-pack", name: "x", pages: [] }),
    ).toThrow(MarketError);
    expect(() =>
      parseMarketPack({ id: "my-pack", name: "x", pages: [{ name: "p", blocks: "x" }] }),
    ).toThrow(MarketError);
    expect(() =>
      parseMarketPack({ id: "my-pack", name: "x", tags: ["ok", 1], pages: [page] }),
    ).toThrow(MarketError);
  });

  it("builds a preview outline from headings", () => {
    expect(
      pageOutline([heading("目标"), paragraph("正文"), bullet("要点")]),
    ).toEqual(["目标"]);
    expect(pageOutline([paragraph("只有正文")])).toEqual(["只有正文"]);
    expect(
      pageOutline([heading("一"), heading("二"), heading("三")], 2),
    ).toEqual(["一", "二"]);
  });

  it("parses single packs, bundles and export envelopes", () => {
    const page = { name: "首页", blocks: [] };
    const first = { id: "pack-one", name: "第一包", pages: [page] };
    const second = { id: "pack-two", name: "第二包", pages: [page] };

    expect(parseMarketPackFile(first)).toHaveLength(1);
    expect(parseMarketPackFile({ pack: first })).toHaveLength(1);
    expect(parseMarketPackFile({ packs: [first, second] })).toHaveLength(2);
    expect(
      parseMarketPackFile({
        format: "shiguang-template-market",
        version: 1,
        exportedAt: "2026-12-03T00:00:00.000Z",
        packs: [first, second],
      }).map((pack) => pack.id),
    ).toEqual(["pack-one", "pack-two"]);
  });

  it("rejects duplicate ids and unsupported export files", () => {
    const page = { name: "首页", blocks: [] };
    const pack = { id: "pack-one", name: "第一包", pages: [page] };
    expect(() => parseMarketPackFile({ packs: [pack, pack] })).toThrow(
      MarketError,
    );
    expect(() =>
      parseMarketPackFile({ packs: [] }),
    ).toThrow(MarketError);
    expect(() =>
      parseMarketPackFile({
        format: "other-market",
        version: 1,
        packs: [pack],
      }),
    ).toThrow(MarketError);
    expect(() =>
      parseMarketPackFile({
        format: "shiguang-template-market",
        version: 2,
        packs: [pack],
      }),
    ).toThrow(MarketError);
  });
});
