export type PageTemplate = {
  id: string;
  name: string;
  description: string;
  icon: string;
  title: string;
  blocks: unknown[];
};

export function paragraph(text = "") {
  return {
    type: "paragraph",
    props: {},
    content: text ? [{ type: "text", text, styles: {} }] : [],
    children: [],
  };
}

export function heading(text: string, level = 2) {
  return {
    type: "heading",
    props: { level },
    content: [{ type: "text", text, styles: {} }],
    children: [],
  };
}

export function bullet(text: string) {
  return {
    type: "bulletListItem",
    props: {},
    content: [{ type: "text", text, styles: {} }],
    children: [],
  };
}

export function numbered(text: string) {
  return {
    type: "numberedListItem",
    props: {},
    content: [{ type: "text", text, styles: {} }],
    children: [],
  };
}

export function todo(text: string) {
  return {
    type: "checkListItem",
    props: { checked: false },
    content: [{ type: "text", text, styles: {} }],
    children: [],
  };
}

export const PAGE_TEMPLATES: PageTemplate[] = [
  {
    id: "blank",
    name: "空白页面",
    description: "从一张白纸开始",
    icon: "📄",
    title: "",
    blocks: [],
  },
  {
    id: "meeting",
    name: "会议记录",
    description: "信息、议题、结论与行动项",
    icon: "🗓️",
    title: "会议记录",
    blocks: [
      heading("会议信息"),
      bullet("日期："),
      bullet("参与人："),
      bullet("目标："),
      heading("议题"),
      numbered(""),
      numbered(""),
      heading("结论"),
      paragraph(""),
      heading("行动项"),
      todo(""),
      todo(""),
    ],
  },
  {
    id: "weekly",
    name: "周计划",
    description: "本周目标、进展与下周安排",
    icon: "🧭",
    title: "周计划",
    blocks: [
      heading("本周目标"),
      todo(""),
      todo(""),
      heading("进展"),
      paragraph(""),
      heading("下周计划"),
      todo(""),
      todo(""),
    ],
  },
  {
    id: "reading",
    name: "读书笔记",
    description: "书籍信息、观点、摘录与行动",
    icon: "📚",
    title: "读书笔记",
    blocks: [
      heading("书籍信息"),
      bullet("书名："),
      bullet("作者："),
      bullet("读完时间："),
      heading("核心观点"),
      paragraph(""),
      heading("摘录"),
      {
        type: "quote",
        props: {},
        content: [],
        children: [],
      },
      heading("给我的行动"),
      todo(""),
    ],
  },
  {
    id: "idea",
    name: "灵感收集",
    description: "一句话想法，以及为什么重要",
    icon: "💡",
    title: "灵感",
    blocks: [
      heading("一句话想法"),
      paragraph(""),
      heading("为什么重要"),
      paragraph(""),
      heading("下一步"),
      todo(""),
    ],
  },
];

export function templateBlocks(template: PageTemplate): unknown[] {
  function withIds(blocks: unknown[]): unknown[] {
    return blocks.map((raw) => {
      const block = raw as { children?: unknown[] };
      return {
        ...block,
        id: crypto.randomUUID(),
        children: withIds(block.children ?? []),
      };
    });
  }
  return withIds(template.blocks);
}
