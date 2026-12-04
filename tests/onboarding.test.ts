import { describe, expect, it } from "vitest";
import { MANUAL_PAGE_TITLE, manualBlocks } from "@/lib/onboarding";

function texts(blocks: unknown[]): string[] {
  const out: string[] = [];
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as {
      content?: Array<{ text?: string }>;
      children?: unknown[];
    };
    for (const node of block.content ?? []) {
      if (node?.text) out.push(node.text);
    }
    if (block.children) out.push(...texts(block.children));
  }
  return out;
}

describe("操作手册", () => {
  const blocks = manualBlocks();
  const all = texts(blocks).join("\n");

  it("标题固定为操作手册", () => {
    expect(MANUAL_PAGE_TITLE).toBe("操作手册");
  });

  it("包含主要章节", () => {
    for (const title of ["快速开始", "组织与检索", "数据表", "备份与迁移", "快捷键", "技术栈"]) {
      expect(all).toContain(title);
    }
  });

  it("包含实际快捷键", () => {
    for (const key of ["Ctrl/⌘ K", "Ctrl/⌘ Shift K", "Ctrl/⌘ S", "Ctrl/⌘ F", "Ctrl/⌘ \\"]) {
      expect(all).toContain(key);
    }
  });

  it("包含技术栈信息", () => {
    for (const tech of ["Next.js", "React", "BlockNote", "SQLite", "PostgreSQL", "Tauri"]) {
      expect(all).toContain(tech);
    }
  });

  it("每个区块结构完整", () => {
    for (const raw of blocks) {
      const block = raw as { type?: string; content?: unknown; children?: unknown };
      expect(typeof block.type).toBe("string");
      expect(Array.isArray(block.content)).toBe(true);
      expect(Array.isArray(block.children)).toBe(true);
    }
  });
});
