import { describe, expect, it } from "vitest";
import { blocksToMarkdown } from "@/lib/markdown";

describe("blocksToMarkdown", () => {
  it("returns an empty string for non-array input", () => {
    expect(blocksToMarkdown(null)).toBe("");
    expect(blocksToMarkdown("nope")).toBe("");
  });

  it("serializes common block types", () => {
    const markdown = blocksToMarkdown([
      { type: "heading", props: { level: 2 }, content: [{ type: "text", text: "标题" }] },
      { type: "bulletListItem", content: [{ type: "text", text: "条目" }] },
      { type: "numberedListItem", content: [{ type: "text", text: "第一" }] },
      { type: "checkListItem", props: { checked: true }, content: [{ type: "text", text: "完成" }] },
      { type: "quote", content: [{ type: "text", text: "引用" }] },
      { type: "divider" },
    ]);
    expect(markdown).toContain("## 标题");
    expect(markdown).toContain("- 条目");
    expect(markdown).toContain("1. 第一");
    expect(markdown).toContain("- [x] 完成");
    expect(markdown).toContain("> 引用");
    expect(markdown).toContain("---");
  });

  it("serializes code blocks with language", () => {
    const markdown = blocksToMarkdown([
      { type: "codeBlock", props: { language: "ts" }, content: [{ type: "text", text: "let x = 1" }] },
    ]);
    expect(markdown).toBe("```ts\nlet x = 1\n```");
  });

  it("serializes images from url and caption props", () => {
    const markdown = blocksToMarkdown([
      { type: "image", props: { url: "/api/files/a.png", caption: "图" }, content: [] },
    ]);
    expect(markdown).toBe("![图](/api/files/a.png)");
  });

  it("applies inline styles and links", () => {
    const markdown = blocksToMarkdown([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "粗", styles: { bold: true } },
          { type: "text", text: "斜", styles: { italic: true } },
          { type: "text", text: "码", styles: { code: true } },
          { type: "text", text: "删", styles: { strike: true } },
          { type: "link", href: "https://example.com", content: [{ type: "text", text: "点" }] },
        ],
      },
    ]);
    expect(markdown).toContain("**粗**");
    expect(markdown).toContain("*斜*");
    expect(markdown).toContain("`码`");
    expect(markdown).toContain("~~删~~");
    expect(markdown).toContain("[点](https://example.com)");
  });

  it("renders page links as wiki links", () => {
    const markdown = blocksToMarkdown([
      { type: "paragraph", content: [{ type: "pageLink", props: { title: "另一页" } }] },
    ]);
    expect(markdown).toBe("[[另一页]]");
  });

  it("indents child blocks by two spaces", () => {
    const markdown = blocksToMarkdown([
      {
        type: "bulletListItem",
        content: [{ type: "text", text: "父" }],
        children: [{ type: "bulletListItem", content: [{ type: "text", text: "子" }] }],
      },
    ]);
    expect(markdown).toBe("- 父\n  - 子");
  });
});
