import { getPage, listPages, updatePage } from "@/lib/pages";
import { asyncListPages, asyncUpdatePage } from "@/lib/pages-async";
import type { Page } from "@/lib/types";

export type TagStat = {
  tag: string;
  count: number;
  updatedAt: string;
};

export function listTagStats(): TagStat[] {
  const stats = new Map<string, TagStat>();
  for (const page of listPages()) {
    for (const raw of page.tags) {
      const tag = raw.trim();
      if (!tag) continue;
      const current = stats.get(tag);
      if (current) {
        current.count += 1;
        if (page.updatedAt > current.updatedAt) current.updatedAt = page.updatedAt;
      } else {
        stats.set(tag, {
          tag,
          count: 1,
          updatedAt: page.updatedAt,
        });
      }
    }
  }
  return [...stats.values()].sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh-CN"),
  );
}

function normalize(value: string): string {
  return value.replace(/^#/, "").trim().slice(0, 20);
}

export function renameTag(from: string, to: string): number {
  const source = normalize(from);
  const target = normalize(to);
  if (!source || !target || source === target) return 0;
  let changed = 0;
  for (const page of listPages()) {
    if (!page.tags.includes(source)) continue;
    const tags: string[] = [];
    for (const tag of page.tags) {
      const next = tag === source ? target : tag;
      if (!tags.includes(next)) tags.push(next);
    }
    updatePage(page.id, { tags: tags.slice(0, 12) });
    changed += 1;
  }
  return changed;
}

export function deleteTag(tag: string): number {
  const target = normalize(tag);
  if (!target) return 0;
  let changed = 0;
  for (const page of listPages()) {
    if (!page.tags.includes(target)) continue;
    updatePage(page.id, {
      tags: page.tags.filter((item) => item !== target),
    });
    changed += 1;
  }
  return changed;
}

export function countTag(tag: string): number {
  const target = normalize(tag);
  if (!target) return 0;
  return listPages().filter((page) => page.tags.includes(target)).length;
}

export function getTagPage(id: string) {
  return getPage(id);
}

export function tagStatsOf(pages: Page[]): TagStat[] {
  const stats = new Map<string, TagStat>();
  for (const page of pages) {
    for (const raw of page.tags) {
      const tag = raw.trim();
      if (!tag) continue;
      const current = stats.get(tag);
      if (current) {
        current.count += 1;
        if (page.updatedAt > current.updatedAt) current.updatedAt = page.updatedAt;
      } else {
        stats.set(tag, { tag, count: 1, updatedAt: page.updatedAt });
      }
    }
  }
  return [...stats.values()].sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh-CN"),
  );
}

export async function listTagStatsAsync(pages?: Page[]): Promise<TagStat[]> {
  return tagStatsOf(pages ?? (await asyncListPages()));
}

export async function renameTagAsync(
  from: string,
  to: string,
  pages?: Page[],
): Promise<number> {
  const source = normalize(from);
  const target = normalize(to);
  if (!source || !target || source === target) return 0;
  const scoped = pages ?? (await asyncListPages());
  let changed = 0;
  for (const page of scoped) {
    if (!page.tags.includes(source)) continue;
    const tags: string[] = [];
    for (const tag of page.tags) {
      const next = tag === source ? target : tag;
      if (!tags.includes(next)) tags.push(next);
    }
    await asyncUpdatePage(page.id, { tags: tags.slice(0, 12) });
    changed += 1;
  }
  return changed;
}

export async function deleteTagAsync(
  tag: string,
  pages?: Page[],
): Promise<number> {
  const target = normalize(tag);
  if (!target) return 0;
  const scoped = pages ?? (await asyncListPages());
  let changed = 0;
  for (const page of scoped) {
    if (!page.tags.includes(target)) continue;
    await asyncUpdatePage(page.id, {
      tags: page.tags.filter((item) => item !== target),
    });
    changed += 1;
  }
  return changed;
}