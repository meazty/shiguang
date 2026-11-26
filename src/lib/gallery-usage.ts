import { getDb } from "@/lib/db";

/**
 * Build one searchable blob of everything that can reference a gallery image:
 * page docs, versions, covers/icons, workspace icons, comments and meta.
 */
export function galleryReferenceText(): string {
  const db = getDb();
  const rows: Array<{ value?: string | null }> = [];
  rows.push(...(db.prepare("SELECT doc AS value FROM page_docs").all() as typeof rows));
  rows.push(
    ...(db.prepare("SELECT doc AS value FROM page_versions").all() as typeof rows),
  );
  rows.push(
    ...(db
      .prepare("SELECT COALESCE(cover, '') || ' ' || COALESCE(icon, '') AS value FROM pages")
      .all() as typeof rows),
  );
  rows.push(
    ...(db.prepare("SELECT icon AS value FROM workspaces").all() as typeof rows),
  );
  rows.push(
    ...(db.prepare("SELECT body AS value FROM comments").all() as typeof rows),
  );
  rows.push(...(db.prepare("SELECT value FROM meta").all() as typeof rows));
  return rows.map((row) => row.value ?? "").join("\n");
}

export function countOccurrences(text: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let index = 0;
  while (true) {
    const found = text.indexOf(needle, index);
    if (found < 0) break;
    count += 1;
    index = found + needle.length;
  }
  return count;
}

export function galleryUsage(
  items: Array<{ key: string; url: string }>,
  text = galleryReferenceText(),
): Record<string, number> {
  const usage: Record<string, number> = {};
  for (const item of items) {
    usage[item.key] =
      countOccurrences(text, item.url) + countOccurrences(text, item.key);
  }
  return usage;
}
export type GalleryReference = {
  pageId: string;
  title: string;
  kind: "页面" | "历史版本" | "评论";
};

export function galleryReferenceDetails(
  url: string,
  key: string,
): GalleryReference[] {
  const db = getDb();
  const matches = (value: unknown) =>
    typeof value === "string" &&
    (value.includes(url) || (key.length > 3 && value.includes(key)));

  const pages = db
    .prepare(
      `SELECT p.id, p.title, p.cover, p.icon, d.doc
       FROM pages p LEFT JOIN page_docs d ON d.page_id = p.id
       WHERE p.archived_at IS NULL`,
    )
    .all() as Array<{
    id: string;
    title?: string;
    cover?: string | null;
    icon?: string | null;
    doc?: string | null;
  }>;

  const found = new Map<string, GalleryReference>();
  for (const page of pages) {
    if (
      matches(page.cover) ||
      matches(page.icon) ||
      matches(page.doc)
    ) {
      found.set(page.id, {
        pageId: page.id,
        title: page.title?.trim() || "未命名",
        kind: "页面",
      });
    }
  }

  const versions = db
    .prepare(
      `SELECT v.page_id, p.title, v.doc FROM page_versions v
       JOIN pages p ON p.id = v.page_id WHERE p.archived_at IS NULL`,
    )
    .all() as Array<{ page_id: string; title?: string; doc?: string }>;
  for (const version of versions) {
    if (matches(version.doc) && !found.has(version.page_id)) {
      found.set(version.page_id, {
        pageId: version.page_id,
        title: version.title?.trim() || "未命名",
        kind: "历史版本",
      });
    }
  }

  const comments = db
    .prepare(
      `SELECT c.page_id, p.title, c.body FROM comments c
       JOIN pages p ON p.id = c.page_id WHERE p.archived_at IS NULL`,
    )
    .all() as Array<{ page_id: string; title?: string; body?: string }>;
  for (const comment of comments) {
    if (matches(comment.body) && !found.has(comment.page_id)) {
      found.set(comment.page_id, {
        pageId: comment.page_id,
        title: comment.title?.trim() || "未命名",
        kind: "评论",
      });
    }
  }

  return [...found.values()].slice(0, 20);
}
export type UsageDetail = { label: string; count: number };

export function galleryUsageBreakdown(
  url: string,
  key: string,
): UsageDetail[] {
  const db = getDb();
  const count = (value: unknown) => {
    if (typeof value !== "string") return 0;
    return (
      countOccurrences(value, url) +
      (key.length > 3 ? countOccurrences(value, key) : 0)
    );
  };

  const docs = db
    .prepare("SELECT doc AS value FROM page_versions")
    .all() as Array<{ value?: string }>;
  const versions = docs.reduce((sum, row) => sum + count(row.value), 0);

  const comments = (
    db.prepare("SELECT body AS value FROM comments").all() as Array<{
      value?: string;
    }>
  ).reduce((sum, row) => sum + count(row.value), 0);

  const covers = (
    db
      .prepare(
        "SELECT COALESCE(cover, '') || ' ' || COALESCE(icon, '') AS value FROM pages",
      )
      .all() as Array<{ value?: string }>
  ).reduce((sum, row) => sum + count(row.value), 0);

  const workspaceIcons = (
    db.prepare("SELECT icon AS value FROM workspaces").all() as Array<{
      value?: string;
    }>
  ).reduce((sum, row) => sum + count(row.value), 0);

  const meta = (
    db.prepare("SELECT value FROM meta").all() as Array<{ value?: string }>
  ).reduce((sum, row) => sum + count(row.value), 0);

  return [
    { label: "历史版本", count: versions },
    { label: "评论", count: comments },
    { label: "封面 / 图标", count: covers },
    { label: "工作区图标", count: workspaceIcons },
    { label: "其他设置", count: meta },
  ].filter((item) => item.count > 0);
}
export type UsageDetailRef = {
  label: string;
  pageId: string | null;
  title: string;
};

export function galleryUsageDetailRefs(
  url: string,
  key: string,
): UsageDetailRef[] {
  const db = getDb();
  const matches = (value: unknown) =>
    typeof value === "string" &&
    (value.includes(url) || (key.length > 3 && value.includes(key)));

  const refs: UsageDetailRef[] = [];
  const seen = new Set<string>();

  const push = (label: string, pageId: string | null, title: string) => {
    const id = `${label}:${pageId ?? title}`;
    if (seen.has(id)) return;
    seen.add(id);
    refs.push({ label, pageId, title });
  };

  const pages = db
    .prepare("SELECT id, title, cover, icon FROM pages WHERE archived_at IS NULL")
    .all() as Array<{
    id: string;
    title?: string;
    cover?: string | null;
    icon?: string | null;
  }>;
  for (const page of pages) {
    if (matches(page.cover) || matches(page.icon)) {
      push("封面 / 图标", page.id, page.title?.trim() || "未命名");
    }
  }

  const versions = db
    .prepare(
      `SELECT v.page_id, p.title, v.doc FROM page_versions v
       JOIN pages p ON p.id = v.page_id WHERE p.archived_at IS NULL`,
    )
    .all() as Array<{ page_id: string; title?: string; doc?: string }>;
  for (const version of versions) {
    if (matches(version.doc)) {
      push("历史版本", version.page_id, version.title?.trim() || "未命名");
    }
  }

  const comments = db
    .prepare(
      `SELECT c.page_id, p.title, c.body FROM comments c
       JOIN pages p ON p.id = c.page_id WHERE p.archived_at IS NULL`,
    )
    .all() as Array<{ page_id: string; title?: string; body?: string }>;
  for (const comment of comments) {
    if (matches(comment.body)) {
      push("评论", comment.page_id, comment.title?.trim() || "未命名");
    }
  }

  const workspaces = db
    .prepare("SELECT name, icon FROM workspaces")
    .all() as Array<{ name?: string; icon?: string | null }>;
  for (const workspace of workspaces) {
    if (matches(workspace.icon)) {
      push("工作区图标", null, workspace.name?.trim() || "工作区");
    }
  }

  return refs;
}