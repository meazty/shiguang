import { getDoc, listPages } from "@/lib/pages";
import { asyncGetDoc, asyncListPages } from "@/lib/pages-async";
import type { Page } from "@/lib/types";

export type TaskItem = {
  blockId: string;
  text: string;
  checked: boolean;
  pageId: string;
  pageTitle: string;
  pageIcon: string | null;
  tags: string[];
  pageUpdatedAt: string;
};

function inlineText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((node) => {
      if (!node || typeof node !== "object") return "";
      const item = node as { text?: string; content?: unknown };
      return `${item.text ?? ""}${inlineText(item.content)}`;
    })
    .join("");
}

function walkTasks(
  blocks: unknown,
  page: {
    id: string;
    title: string;
    icon: string | null;
    tags: string[];
    updatedAt: string;
  },
  out: TaskItem[],
): void {
  if (!Array.isArray(blocks)) return;
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as {
      id?: string;
      type?: string;
      props?: { checked?: boolean };
      content?: unknown;
      children?: unknown;
    };
    if (block.type === "checkListItem" && block.id) {
      const text = inlineText(block.content).trim();
      if (text) {
        out.push({
          blockId: block.id,
          text,
          checked: block.props?.checked === true,
          pageId: page.id,
          pageTitle: page.title.trim() || "未命名",
          pageIcon: page.icon,
          tags: page.tags,
          pageUpdatedAt: page.updatedAt,
        });
      }
    }
    walkTasks(block.children, page, out);
  }
}

export function listTasks(): TaskItem[] {
  const tasks: TaskItem[] = [];
  for (const page of listPages()) {
    const doc = getDoc(page.id);
    if (!doc) continue;
    try {
      walkTasks(JSON.parse(doc), page, tasks);
    } catch {
      /* skip malformed docs */
    }
  }
  return tasks.sort(
    (a, b) =>
      new Date(b.pageUpdatedAt).getTime() -
      new Date(a.pageUpdatedAt).getTime(),
  );
}

export async function listTasksAsync(pages?: Page[]): Promise<TaskItem[]> {
  const tasks: TaskItem[] = [];
  const scoped = pages ?? (await asyncListPages());
  for (const page of scoped) {
    const doc = await asyncGetDoc(page.id);
    if (!doc) continue;
    try {
      walkTasks(JSON.parse(doc), page, tasks);
    } catch {
      /* skip malformed docs */
    }
  }
  return tasks.sort(
    (a, b) =>
      new Date(b.pageUpdatedAt).getTime() -
      new Date(a.pageUpdatedAt).getTime(),
  );
}