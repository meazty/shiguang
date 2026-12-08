export type ObsidianFrontmatter = {
  body: string;
  title: string | null;
  tags: string[];
};

const FRONTMATTER = /^(?:\uFEFF)?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const IGNORED_SEGMENTS = new Set([".obsidian", ".trash", ".git", "__MACOSX"]);

function cleanScalar(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, "").trim();
}

function addTag(tags: string[], raw: string): void {
  const tag = cleanScalar(raw).replace(/^#+/, "").trim();
  if (!tag || tag.length > 64 || tags.length >= 30 || tags.includes(tag)) return;
  tags.push(tag);
}

/** Obsidian YAML frontmatter: only title / tags are used, the rest is dropped. */
export function parseObsidianFrontmatter(markdown: string): ObsidianFrontmatter {
  const match = markdown.match(FRONTMATTER);
  if (!match) return { body: markdown, title: null, tags: [] };
  const body = markdown.slice(match[0].length);
  let title: string | null = null;
  const tags: string[] = [];
  let listMode = false;

  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const item = line.match(/^\s*-\s+(.*)$/);
    if (listMode && item) {
      addTag(tags, item[1]);
      continue;
    }
    const pair = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!pair) continue;
    const key = pair[1].toLowerCase();
    const value = pair[2].trim();
    if (key === "title") {
      if (value) title = cleanScalar(value);
      continue;
    }
    if (key !== "tags" && key !== "tag") continue;
    if (!value) {
      listMode = true;
      continue;
    }
    listMode = false;
    const list = value.startsWith("[") && value.endsWith("]")
      ? value.slice(1, -1)
      : value;
    for (const part of list.split(",")) addTag(tags, part);
  }

  return { body, title, tags };
}

export function isIgnoredArchivePath(name: string): boolean {
  return name
    .replace(/\\/g, "/")
    .split("/")
    .some((segment) => IGNORED_SEGMENTS.has(segment));
}

function resolveAsset(
  name: string,
  assets: Map<string, string>,
): { url: string; label: string } | null {
  const key = name.trim();
  if (!key) return null;
  const label = key.split("/").pop() ?? key;
  const url = assets.get(key) ?? assets.get(label);
  return url ? { url, label } : null;
}

/** `![[image.png|alt]]` -> `![alt](url)`; unknown embeds degrade to plain text. */
export function replaceObsidianEmbeds(
  markdown: string,
  assets: Map<string, string>,
): string {
  return markdown.replace(
    /!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g,
    (_match, rawName: string, rawAlt?: string) => {
      const resolved = resolveAsset(rawName, assets);
      if (!resolved) return rawName.trim();
      const alt = (rawAlt ?? "").trim();
      return `![${alt && !/^\d+$/.test(alt) ? alt : ""}](${resolved.url})`;
    },
  );
}

/** `[[Page|alias]]` / `[[Page#Heading]]` -> readable text. */
export function replaceObsidianWikilinks(markdown: string): string {
  return markdown.replace(
    /\[\[([^\]|#]+)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/g,
    (_match, rawName: string, heading?: string, alias?: string) => {
      const aliasText = (alias ?? "").trim();
      if (aliasText) return aliasText;
      const name = rawName.trim();
      const section = (heading ?? "").trim();
      return section ? `${name} > ${section}` : name;
    },
  );
}
