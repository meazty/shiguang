import type { PartialBlock } from "@blocknote/core";

const html = new Map<string, { html: string; width: number; height: number }>();
const boards = new Map<
  string,
  { scene: string; width: number; height: number }
>();
const databases = new Map<string, { databaseId: string }>();

function walk(blocks: unknown[]) {
  return blocks.map((raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const record = raw as Record<string, unknown>;
    const props = (record.props ?? {}) as Record<string, unknown>;
    const id = String(record.id ?? "");
    if (record.type === "htmlEmbed") {
      if (id) {
        html.set(id, {
          html: String(props.html ?? ""),
          width: Number(props.width ?? 0),
          height: Number(props.height ?? 260),
        });
      }
      return {
        id: record.id,
        type: "codeBlock",
        props: { language: "html" },
        content: [{ type: "text", text: "正在加载 HTML…", styles: { italic: true } }],
        children: [],
      };
    }
    if (record.type === "database") {
      if (id) {
        databases.set(id, { databaseId: String(props.databaseId ?? "") });
      }
      return {
        id: record.id,
        type: "codeBlock",
        props: { language: "text" },
        content: [
          {
            type: "text",
            text: "正在加载数据表格…",
            styles: { italic: true },
          },
        ],
        children: [],
      };
    }
    if (record.type === "whiteboard") {
      if (id) {
        boards.set(id, {
          scene: String(props.scene ?? ""),
          width: Number(props.width ?? 0),
          height: Number(props.height ?? 420),
        });
      }
      return {
        id: record.id,
        type: "codeBlock",
        props: { language: "text" },
        content: [{ type: "text", text: "正在加载画板…", styles: { italic: true } }],
        children: [],
      };
    }
    return record;
  });
}

export function collectReadonlyEmbeds(doc: string | null) {
  if (!doc) return;
  try {
    const parsed = JSON.parse(doc) as unknown;
    if (Array.isArray(parsed)) walk(parsed);
  } catch {
    /* ignore */
  }
}

export function normalizeReadonlyEmbeds(blocks: unknown[]): PartialBlock[] {
  return walk(blocks) as PartialBlock[];
}

export function hydrateReadonlyEmbeds(editor: {
  document: Array<Record<string, any>>;
  replaceBlocks: (ids: string[], blocks: unknown[]) => void;
}) {
  let attempts = 0;
  const timer = window.setInterval(() => {
    attempts += 1;
    for (const block of editor.document) {
      if (block.type !== "codeBlock") continue;
      const content = Array.isArray(block.content)
        ? block.content.map((item: { text?: string }) => item.text ?? "").join("")
        : "";
      if (content.includes("正在加载画板")) {
        const entry = boards.get(block.id) ?? boards.values().next().value;
        if (entry) {
          editor.replaceBlocks(
            [block.id],
            [
              {
                type: "whiteboard",
                props: {
                  scene: entry.scene,
                  width: entry.width,
                  height: entry.height,
                },
              },
            ] as never,
          );
        }
      } else if (content.includes("正在加载数据表格")) {
        const entry =
          databases.get(block.id) ?? databases.values().next().value;
        if (entry) {
          editor.replaceBlocks(
            [block.id],
            [
              {
                type: "database",
                props: { databaseId: entry.databaseId },
              },
            ] as never,
          );
        }
      } else if (content.includes("正在加载 HTML")) {
        const entry = html.get(block.id) ?? html.values().next().value;
        if (entry) {
          editor.replaceBlocks(
            [block.id],
            [
              {
                type: "htmlEmbed",
                props: {
                  html: entry.html,
                  width: entry.width,
                  height: entry.height,
                },
              },
            ] as never,
          );
        }
      }
    }
    if (attempts > 40) window.clearInterval(timer);
  }, 50);
  return () => window.clearInterval(timer);
}
