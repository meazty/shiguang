export function parseSearchQuery(value: string): {
  text: string;
  filters: Record<string, string>;
} {
  const filters: Record<string, string> = {};
  const text = value
    .replace(/(tag|before|after|has):(\S+)/gi, (_, key: string, val: string) => {
      filters[key.toLowerCase()] = val;
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();
  return { text, filters };
}
