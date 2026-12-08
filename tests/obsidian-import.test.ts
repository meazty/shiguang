import { describe, expect, it } from "vitest";
import {
  isIgnoredArchivePath,
  parseObsidianFrontmatter,
  replaceObsidianEmbeds,
  replaceObsidianWikilinks,
} from "@/lib/obsidian-import";
import { notionMarkdownToBlocks } from "@/lib/notion-import";

describe("parseObsidianFrontmatter", () => {
  it("keeps documents without frontmatter untouched", () => {
    expect(parseObsidianFrontmatter("# 标题\n正文")).toEqual({
      body: "# 标题\n正文",
      title: null,
      tags: [],
    });
  });

  it("reads title and inline tags, then strips the block", () => {
    const parsed = parseObsidianFrontmatter(
      ['---', 'title: "灵感"', "tags: [idea, quick]", "---", "正文"].join("\n"),
    );
    expect(parsed.title).toBe("灵感");
    expect(parsed.tags).toEqual(["idea", "quick"]);
    expect(parsed.body).toBe("正文");
  });

  it("reads block tag lists and strips leading hashes", () => {
    const parsed = parseObsidianFrontmatter(
      ["---", "tags:", "  - #知识", "  - 知识", "  - reading", "---", "body"].join(
        "\n",
      ),
    );
    expect(parsed.tags).toEqual(["知识", "reading"]);
  });

  it("ignores unterminated frontmatter", () => {
    const markdown = ["---", "title: broken", "body"].join("\n");
    expect(parseObsidianFrontmatter(markdown)).toEqual({
      body: markdown,
      title: null,
      tags: [],
    });
  });
});

describe("replaceObsidianEmbeds", () => {
  const assets = new Map([
    ["attachments/pic.png", "/api/files/imported-a.png"],
    ["pic.png", "/api/files/imported-a.png"],
  ]);

  it("rewrites asset embeds with captions and ignores numeric widths", () => {
    expect(replaceObsidianEmbeds("![[attachments/pic.png|封面]]", assets)).toBe(
      "![封面](/api/files/imported-a.png)",
    );
    expect(replaceObsidianEmbeds("![[pic.png|320]]", assets)).toBe(
      "![](/api/files/imported-a.png)",
    );
  });

  it("degrades unknown embeds to plain text", () => {
    expect(replaceObsidianEmbeds("![[另一篇笔记]]", assets)).toBe("另一篇笔记");
  });
});

describe("replaceObsidianWikilinks", () => {
  it("rewrites aliases and headings to readable text", () => {
    expect(replaceObsidianWikilinks("[[项目 A]] 和 [[项目 A|别名]]")).toBe(
      "项目 A 和 别名",
    );
    expect(replaceObsidianWikilinks("[[项目 A#进展]]")).toBe("项目 A > 进展");
  });

  it("leaves the converted image syntax intact", () => {
    const markdown = replaceObsidianWikilinks("![图](/api/files/a.png)");
    expect(markdown).toBe("![图](/api/files/a.png)");
  });
});

describe("isIgnoredArchivePath", () => {
  it("skips Obsidian metadata and system directories", () => {
    expect(isIgnoredArchivePath(".obsidian/app.json")).toBe(true);
    expect(isIgnoredArchivePath("Vault/.obsidian/workspace.json")).toBe(true);
    expect(isIgnoredArchivePath(".trash/old.md")).toBe(true);
    expect(isIgnoredArchivePath("__MACOSX/._a.md")).toBe(true);
    expect(isIgnoredArchivePath("notes/.git/config")).toBe(true);
    expect(isIgnoredArchivePath("notes/idea.md")).toBe(false);
  });
});

describe("obsidian markdown pipeline", () => {
  it("produces image blocks and clean link text", () => {
    const parsed = parseObsidianFrontmatter(
      ["---", "tags: [idea]", "---", "![[pic.png]]", "见 [[项目 A]]"].join("\n"),
    );
    const assets = new Map([["pic.png", "/api/files/a.png"]]);
    const markdown = replaceObsidianWikilinks(
      replaceObsidianEmbeds(parsed.body, assets),
    );
    const blocks = notionMarkdownToBlocks(markdown);
    expect(parsed.tags).toEqual(["idea"]);
    expect(blocks.map((block) => block.type)).toEqual(["image", "paragraph"]);
    expect(blocks[0].props.url).toBe("/api/files/a.png");
    expect(blocks[1].content[0].text).toBe("见 项目 A");
  });
});
