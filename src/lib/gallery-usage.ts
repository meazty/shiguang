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
