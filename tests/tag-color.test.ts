import { describe, expect, it } from "vitest";
import { TAG_COLOR_LABELS, tagColorClass, tagColorIndex } from "@/lib/tag-color";

describe("tag-color", () => {
  it("returns a stable index for the same tag", () => {
    expect(tagColorIndex("工作")).toBe(tagColorIndex("工作"));
    expect(tagColorIndex("reading-list")).toBe(tagColorIndex("reading-list"));
  });

  it("keeps the index inside the palette range", () => {
    const tags = ["a", "读书记录", "todo", "长标签名称示例", "", "x-y-z"];
    for (const tag of tags) {
      const index = tagColorIndex(tag);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(TAG_COLOR_LABELS.length);
      expect(Number.isInteger(index)).toBe(true);
    }
  });

  it("derives the class name from the index", () => {
    expect(tagColorClass("工作")).toBe(`tag-color-${tagColorIndex("工作")}`);
  });

  it("exposes one label per palette entry", () => {
    expect(TAG_COLOR_LABELS.length).toBeGreaterThan(0);
  });
});
