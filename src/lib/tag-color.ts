const TAG_COLORS = 6;

/** Stable, low-saturation tag color index derived from the tag name. */
export function tagColorIndex(tag: string): number {
  let hash = 0;
  for (let index = 0; index < tag.length; index += 1) {
    hash = (hash * 31 + tag.charCodeAt(index)) >>> 0;
  }
  return hash % TAG_COLORS;
}

export function tagColorClass(tag: string): string {
  return `tag-color-${tagColorIndex(tag)}`;
}
export const TAG_COLOR_LABELS = ["蓝", "绿", "琥珀", "玫红", "紫", "灰蓝"];