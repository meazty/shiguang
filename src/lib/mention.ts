export const MENTION_PATTERN =
  /(?<![\p{L}\p{N}_@.])@([\p{L}\p{N}_-]{1,40}(?:\.[\p{L}\p{N}_-]+)*)/gu;

export function extractMentions(body: string): string[] {
  const names = new Set<string>();
  for (const match of body.matchAll(MENTION_PATTERN)) {
    const name = match[1]?.trim();
    if (name) names.add(name.toLowerCase());
  }
  return [...names];
}

export type MentionSegment = { text: string; mention: boolean };

export function splitMentions(body: string): MentionSegment[] {
  const segments: MentionSegment[] = [];
  let cursor = 0;
  for (const match of body.matchAll(MENTION_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ text: body.slice(cursor, start), mention: false });
    }
    segments.push({ text: match[0], mention: true });
    cursor = start + match[0].length;
  }
  if (cursor < body.length) {
    segments.push({ text: body.slice(cursor), mention: false });
  }
  return segments;
}
