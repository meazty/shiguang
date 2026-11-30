import { describe, expect, it } from "vitest";
import { diffDocs, diffStats } from "@/lib/doc-diff";

function para(text: string) {
  return { type: "paragraph", content: [{ type: "text", text }] };
}

function doc(...lines: string[]): string {
  return JSON.stringify(lines.map(para));
}

describe("diffDocs", () => {
  it("marks identical docs as unchanged", () => {
    const value = doc("a", "b");
    expect(diffDocs(value, value)).toEqual([
      { kind: "same", text: "a" },
      { kind: "same", text: "b" },
    ]);
    expect(diffStats(diffDocs(value, value))).toEqual({ added: 0, removed: 0 });
  });

  it("detects an added line", () => {
    const lines = diffDocs(doc("a"), doc("a", "b"));
    expect(diffStats(lines)).toEqual({ added: 1, removed: 0 });
    expect(lines.at(-1)).toEqual({ kind: "add", text: "b" });
  });

  it("detects a removed line", () => {
    const lines = diffDocs(doc("a", "b"), doc("a"));
    expect(diffStats(lines)).toEqual({ added: 0, removed: 1 });
    expect(lines.at(-1)).toEqual({ kind: "remove", text: "b" });
  });

  it("treats an unparseable previous doc as empty", () => {
    expect(diffDocs("{not json", doc("x"))).toEqual([{ kind: "add", text: "x" }]);
  });

  it("formats block labels by type", () => {
    const heading = JSON.stringify([
      { type: "heading", props: { level: 2 }, content: [{ type: "text", text: "Hi" }] },
    ]);
    expect(diffDocs(heading, heading)).toEqual([{ kind: "same", text: "## Hi" }]);

    const unchecked = JSON.stringify([
      { type: "checkListItem", props: { checked: false }, content: [{ type: "text", text: "todo" }] },
    ]);
    expect(diffDocs(unchecked, unchecked)[0].text).toBe("☐ todo");

    const checked = JSON.stringify([
      { type: "checkListItem", props: { checked: true }, content: [{ type: "text", text: "done" }] },
    ]);
    expect(diffDocs(checked, checked)[0].text).toBe("☑ done");
  });

  it("falls back to index diffing for very large docs", () => {
    const many = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => para(`line-${i}`)));
    const lines = diffDocs(many(601), many(601));
    expect(lines).toHaveLength(601);
    expect(lines.every((line) => line.kind === "same")).toBe(true);
  });
});
