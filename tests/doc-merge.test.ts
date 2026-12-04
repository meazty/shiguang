import { describe, expect, it } from "vitest";
import { mergeDocs } from "@/lib/doc-merge";

type Block = {
  id: string;
  type: string;
  props: Record<string, unknown>;
  content: Array<{ type: string; text: string; styles: Record<string, unknown> }>;
  children: Block[];
};

const p = (id: string, text: string, children: Block[] = []): Block => ({
  id,
  type: "paragraph",
  props: {},
  content: [{ type: "text", text, styles: {} }],
  children,
});

const textOf = (block: unknown): string => {
  const content = (block as Block).content ?? [];
  return content.map((node) => node.text).join("");
};

const idsOf = (blocks: unknown[]): string[] =>
  blocks.map((block) => (block as Block).id);

describe("doc-merge", () => {
  it("merges edits to different blocks", () => {
    const base = [p("b1", "第一段"), p("b2", "第二段")];
    const local = [p("b1", "第一段-本地"), p("b2", "第二段")];
    const remote = [p("b1", "第一段"), p("b2", "第二段-远端")];
    const { blocks, conflicts } = mergeDocs(base, local, remote);
    expect(conflicts).toEqual([]);
    expect(idsOf(blocks)).toEqual(["b1", "b2"]);
    expect(textOf(blocks[0])).toBe("第一段-本地");
    expect(textOf(blocks[1])).toBe("第二段-远端");
  });

  it("keeps blocks inserted remotely", () => {
    const base = [p("b1", "一"), p("b2", "二")];
    const local = [p("b1", "一-本地"), p("b2", "二")];
    const remote = [p("b1", "一"), p("b15", "一又二分之一"), p("b2", "二")];
    const { blocks } = mergeDocs(base, local, remote);
    expect(idsOf(blocks)).toEqual(["b1", "b15", "b2"]);
    expect(textOf(blocks[1])).toBe("一又二分之一");
  });

  it("propagates deletions when the other side did not change the block", () => {
    const base = [p("b1", "一"), p("b2", "二")];
    const local = [p("b1", "一")];
    const remote = [p("b1", "一"), p("b2", "二")];
    const { blocks, conflicts } = mergeDocs(base, local, remote);
    expect(idsOf(blocks)).toEqual(["b1"]);
    expect(conflicts).toEqual([]);
  });

  it("prefers the local edit and reports a conflict for the same block", () => {
    const base = [p("b1", "原文")];
    const local = [p("b1", "本地改")];
    const remote = [p("b1", "远端改")];
    const { blocks, conflicts } = mergeDocs(base, local, remote);
    expect(textOf(blocks[0])).toBe("本地改");
    expect(conflicts).toEqual(["b1"]);
  });

  it("treats identical edits as agreement", () => {
    const base = [p("b1", "原文")];
    const local = [p("b1", "同样的改")];
    const remote = [p("b1", "同样的改")];
    const { blocks, conflicts } = mergeDocs(base, local, remote);
    expect(textOf(blocks[0])).toBe("同样的改");
    expect(conflicts).toEqual([]);
  });

  it("merges nested children edited on opposite sides", () => {
    const base = [p("p1", "父", [p("c1", "子")])];
    const local = [p("p1", "父-本地改", [p("c1", "子")])];
    const remote = [p("p1", "父", [p("c1", "子-远端改")])];
    const { blocks, conflicts } = mergeDocs(base, local, remote);
    expect(conflicts).toEqual([]);
    const parent = blocks[0] as Block;
    expect(textOf(parent)).toBe("父-本地改");
    expect(textOf(parent.children[0])).toBe("子-远端改");
  });

  it("picks the remote branch when local is unchanged", () => {
    const base = [p("b1", "原文")];
    const local = [p("b1", "原文")];
    const remote = [p("b1", "远端改")];
    const { blocks } = mergeDocs(base, local, remote);
    expect(textOf(blocks[0])).toBe("远端改");
  });
});
