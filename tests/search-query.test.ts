import { describe, expect, it } from "vitest";
import { parseSearchQuery } from "@/lib/search-query";

describe("parseSearchQuery", () => {
  it("splits filters out of the free-text query", () => {
    const result = parseSearchQuery("hello tag:work before:2024-01-01");
    expect(result.text).toBe("hello");
    expect(result.filters).toEqual({ tag: "work", before: "2024-01-01" });
  });

  it("lowercases filter keys but keeps values", () => {
    const result = parseSearchQuery("TAG:Work has:image");
    expect(result.filters).toEqual({ tag: "Work", has: "image" });
    expect(result.text).toBe("");
  });

  it("collapses whitespace in the remaining text", () => {
    const result = parseSearchQuery("  alpha    beta   gamma  ");
    expect(result.text).toBe("alpha beta gamma");
  });

  it("returns an empty filter map when there are no filters", () => {
    expect(parseSearchQuery("plain words").filters).toEqual({});
  });

  it("keeps only the last value for duplicate filter keys", () => {
    const result = parseSearchQuery("tag:a tag:b");
    expect(result.filters.tag).toBe("b");
  });
});
