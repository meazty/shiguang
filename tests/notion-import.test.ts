import { describe, expect, it } from "vitest";
import { notionMarkdownToBlocks, titleFromMarkdown } from "@/lib/notion-import";

describe("notionMarkdownToBlocks", () => {
  it("maps headings, paragraphs, lists and quotes", () => {
    const blocks = notionMarkdownToBlocks(
      ["# Title", "body text", "- item", "1. first", "> quote"].join("\n"),
    );
    expect(blocks.map((block) => block.type)).toEqual([
      "heading",
      "paragraph",
      "bulletListItem",
      "numberedListItem",
      "quote",
    ]);
    expect(blocks[0].content[0].text).toBe("Title");
    expect(blocks[1].content[0].text).toBe("body text");
  });

  it("clamps heading depth to level 3", () => {
    const blocks = notionMarkdownToBlocks("##### Deep");
    expect(blocks[0].props.level).toBe(3);
  });

  it("parses standalone images with url and caption", () => {
    const blocks = notionMarkdownToBlocks("![截图](/img/a.png)");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe("image");
    expect(blocks[0].props.url).toBe("/img/a.png");
    expect(blocks[0].props.caption).toBe("截图");
  });

  it("collects fenced code into a single code block", () => {
    const blocks = notionMarkdownToBlocks("```\nline1\nline2\n```");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe("codeBlock");
    expect(blocks[0].content[0].text).toBe("line1\nline2");
  });

  it("strips inline link syntax down to readable text", () => {
    const blocks = notionMarkdownToBlocks("[文档](https://example.com)");
    expect(blocks[0].content[0].text).toBe("文档");
  });

  it("always produces at least one block", () => {
    const blocks = notionMarkdownToBlocks("");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe("paragraph");
  });
});

describe("titleFromMarkdown", () => {
  it("uses the first level-1 heading", () => {
    expect(titleFromMarkdown("intro\n# 我的标题\nbody", "fallback")).toBe("我的标题");
  });

  it("falls back when there is no heading", () => {
    expect(titleFromMarkdown("just body", "未命名")).toBe("未命名");
  });
});
