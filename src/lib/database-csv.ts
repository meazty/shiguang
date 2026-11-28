export type CsvProperty = {
  id: string;
  name: string;
  type: string;
};

export function csvText(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (value === null || value === undefined) return "";
  return String(value);
}

export function downloadCsv(
  title: string,
  properties: CsvProperty[],
  rows: Array<{ values: Record<string, unknown> }>,
): void {
  const escape = (value: string) =>
    /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  const lines = [
    properties.map((property) => escape(property.name)).join(","),
    ...rows.map((row) =>
      properties
        .map((property) => escape(csvText(row.values[property.id])))
        .join(","),
    ),
  ];
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${title || "数据表格"}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value.trim()));
}

export function csvValuesForRow(
  properties: CsvProperty[],
  header: string[],
  row: string[],
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [index, name] of header.entries()) {
    const property = properties.find((item) => item.name === name);
    if (!property) continue;
    const raw = (row[index] ?? "").trim();
    if (!raw) continue;
    if (property.type === "number") {
      const number = Number(raw);
      if (Number.isFinite(number)) values[property.id] = number;
    } else if (property.type === "checkbox") {
      values[property.id] = /^(true|1|是|✓)$/i.test(raw);
    } else if (property.type === "multi_select") {
      values[property.id] = raw
        .split(/[,，]/)
        .map((item) => item.trim())
        .filter(Boolean);
    } else {
      values[property.id] = raw;
    }
  }
  return values;
}
