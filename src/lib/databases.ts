import { getAsyncDbAdapter } from "@/lib/db/client";
import { newId, nowIso } from "@/lib/db";

export type DatabasePropertyType =
  | "title"
  | "text"
  | "number"
  | "select"
  | "multi_select"
  | "date"
  | "checkbox"
  | "url";

export type DatabaseProperty = {
  id: string;
  databaseId: string;
  name: string;
  type: DatabasePropertyType;
  options: Record<string, unknown>;
  position: number;
};

export type DatabaseRow = {
  id: string;
  databaseId: string;
  values: Record<string, unknown>;
  position: number;
  createdAt: string;
  updatedAt: string;
};

export type DatabaseViewType =
  | "table"
  | "board"
  | "calendar"
  | "gallery"
  | "list";

export type DatabaseView = {
  id: string;
  databaseId: string;
  name: string;
  type: DatabaseViewType;
  config: Record<string, unknown>;
  position: number;
};

export type DatabaseData = {
  id: string;
  pageId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  properties: DatabaseProperty[];
  rows: DatabaseRow[];
  views: DatabaseView[];
};

function parseObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object") return value as Record<string, unknown>;
  if (typeof value !== "string") return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function asProperty(row: Record<string, unknown>): DatabaseProperty {
  return {
    id: String(row.id),
    databaseId: String(row.database_id),
    name: String(row.name ?? ""),
    type: String(row.type ?? "text") as DatabasePropertyType,
    options: parseObject(row.options),
    position: Number(row.position ?? 0),
  };
}

function asRow(row: Record<string, unknown>): DatabaseRow {
  return {
    id: String(row.id),
    databaseId: String(row.database_id),
    values: parseObject(row.data),
    position: Number(row.position ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function asView(row: Record<string, unknown>): DatabaseView {
  const type = String(row.type ?? "table");
  return {
    id: String(row.id),
    databaseId: String(row.database_id),
    name: String(row.name ?? "表格"),
    type:
      type === "board" ||
      type === "calendar" ||
      type === "gallery" ||
      type === "list"
        ? type
        : "table",
    config: parseObject(row.config),
    position: Number(row.position ?? 0),
  };
}

async function nextPosition(
  table: "database_properties" | "database_rows" | "database_views",
  databaseId: string,
): Promise<number> {
  const row = await getAsyncDbAdapter().get<{ next?: number }>(
    `SELECT COALESCE(MAX(position), 0) + 1000 AS next FROM ${table} WHERE database_id = ?`,
    [databaseId],
  );
  return Number(row?.next ?? 1000);
}

export async function createDatabase(
  pageId: string,
  title = "数据表格",
): Promise<DatabaseData> {
  const db = getAsyncDbAdapter();
  const id = newId();
  const now = nowIso();
  await db.run(
    "INSERT INTO databases (id, page_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    [id, pageId, title, now, now],
  );
  await db.run(
    `INSERT INTO database_properties (id, database_id, name, type, options, position)
     VALUES (?, ?, ?, 'title', '{}', 1000)`,
    [newId(), id, "名称"],
  );
  await db.run(
    `INSERT INTO database_views (id, database_id, name, type, config, position)
     VALUES (?, ?, '表格', 'table', '{}', 1000)`,
    [newId(), id],
  );
  return (await getDatabase(id))!;
}

export async function getDatabase(id: string): Promise<DatabaseData | null> {
  const db = getAsyncDbAdapter();
  const row = await db.get<Record<string, unknown>>(
    "SELECT * FROM databases WHERE id = ?",
    [id],
  );
  if (!row) return null;
  const [properties, rows, views] = await Promise.all([
    db.all<Record<string, unknown>>(
      "SELECT * FROM database_properties WHERE database_id = ? ORDER BY position ASC",
      [id],
    ),
    db.all<Record<string, unknown>>(
      "SELECT * FROM database_rows WHERE database_id = ? ORDER BY position ASC",
      [id],
    ),
    db.all<Record<string, unknown>>(
      "SELECT * FROM database_views WHERE database_id = ? ORDER BY position ASC",
      [id],
    ),
  ]);
  return {
    id: String(row.id),
    pageId: String(row.page_id),
    title: String(row.title ?? ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    properties: properties.map(asProperty),
    rows: rows.map(asRow),
    views: views.map(asView),
  };
}

export async function updateDatabase(
  id: string,
  patch: { title?: string },
): Promise<void> {
  const sets: string[] = [];
  const values: Array<string | null> = [];
  if (patch.title !== undefined) {
    sets.push("title = ?");
    values.push(patch.title);
  }
  if (sets.length === 0) return;
  sets.push("updated_at = ?");
  values.push(nowIso(), id);
  await getAsyncDbAdapter().run(
    `UPDATE databases SET ${sets.join(", ")} WHERE id = ?`,
    values,
  );
}

export async function deleteDatabase(id: string): Promise<void> {
  await getAsyncDbAdapter().run("DELETE FROM databases WHERE id = ?", [id]);
}

export async function createView(
  databaseId: string,
  input: {
    name: string;
    type: DatabaseViewType;
    config?: Record<string, unknown>;
  },
): Promise<DatabaseView> {
  const id = newId();
  await getAsyncDbAdapter().run(
    `INSERT INTO database_views (id, database_id, name, type, config, position)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      databaseId,
      input.name,
      input.type,
      JSON.stringify(input.config ?? {}),
      await nextPosition("database_views", databaseId),
    ],
  );
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM database_views WHERE id = ?",
    [id],
  );
  return asView(row!);
}

export async function createProperty(
  databaseId: string,
  input: {
    name: string;
    type: DatabasePropertyType;
    options?: Record<string, unknown>;
  },
): Promise<DatabaseProperty> {
  const id = newId();
  await getAsyncDbAdapter().run(
    `INSERT INTO database_properties (id, database_id, name, type, options, position)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      databaseId,
      input.name,
      input.type,
      JSON.stringify(input.options ?? {}),
      await nextPosition("database_properties", databaseId),
    ],
  );
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM database_properties WHERE id = ?",
    [id],
  );
  return asProperty(row!);
}

export async function updateProperty(
  databaseId: string,
  propertyId: string,
  patch: {
    name?: string;
    type?: DatabasePropertyType;
    options?: Record<string, unknown>;
  },
): Promise<void> {
  const sets: string[] = [];
  const values: Array<string> = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name);
  }
  if (patch.type !== undefined) {
    sets.push("type = ?");
    values.push(patch.type);
  }
  if (patch.options !== undefined) {
    sets.push("options = ?");
    values.push(JSON.stringify(patch.options));
  }
  if (sets.length === 0) return;
  values.push(databaseId, propertyId);
  await getAsyncDbAdapter().run(
    `UPDATE database_properties SET ${sets.join(", ")} WHERE database_id = ? AND id = ?`,
    values,
  );
}

export async function deleteProperty(
  databaseId: string,
  propertyId: string,
): Promise<void> {
  const db = getAsyncDbAdapter();
  const property = await db.get<{ type?: string }>(
    "SELECT type FROM database_properties WHERE database_id = ? AND id = ?",
    [databaseId, propertyId],
  );
  if (!property || property.type === "title") return;
  await db.run(
    "DELETE FROM database_properties WHERE database_id = ? AND id = ?",
    [databaseId, propertyId],
  );
}

export async function createRow(
  databaseId: string,
  values: Record<string, unknown> = {},
): Promise<DatabaseRow> {
  const safeValues = await normalizeRowValues(databaseId, values);
  const id = newId();
  const now = nowIso();
  await getAsyncDbAdapter().run(
    `INSERT INTO database_rows (id, database_id, data, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      databaseId,
      JSON.stringify(safeValues),
      await nextPosition("database_rows", databaseId),
      now,
      now,
    ],
  );
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM database_rows WHERE id = ?",
    [id],
  );
  return asRow(row!);
}

export async function updateRow(
  databaseId: string,
  rowId: string,
  values: Record<string, unknown>,
): Promise<void> {
  const safeValues = await normalizeRowValues(databaseId, values);
  await getAsyncDbAdapter().run(
    "UPDATE database_rows SET data = ?, updated_at = ? WHERE database_id = ? AND id = ?",
    [JSON.stringify(safeValues), nowIso(), databaseId, rowId],
  );
}

export async function deleteRow(
  databaseId: string,
  rowId: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "DELETE FROM database_rows WHERE database_id = ? AND id = ?",
    [databaseId, rowId],
  );
}

export async function reorderRows(
  databaseId: string,
  ids: string[],
): Promise<void> {
  const db = getAsyncDbAdapter();
  for (const [index, id] of ids.entries()) {
    await db.run(
      "UPDATE database_rows SET position = ? WHERE database_id = ? AND id = ?",
      [(index + 1) * 1000, databaseId, id],
    );
  }
}

export async function updateView(
  databaseId: string,
  viewId: string,
  patch: { name?: string; config?: Record<string, unknown> },
): Promise<void> {
  const sets: string[] = [];
  const values: string[] = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name);
  }
  if (patch.config !== undefined) {
    sets.push("config = ?");
    values.push(JSON.stringify(patch.config));
  }
  if (sets.length === 0) return;
  values.push(databaseId, viewId);
  await getAsyncDbAdapter().run(
    `UPDATE database_views SET ${sets.join(", ")} WHERE database_id = ? AND id = ?`,
    values,
  );
}

/** Clone a database and all of its properties/rows/views for a copied page. */
export async function cloneDatabase(
  sourceId: string,
  pageId: string,
): Promise<string | null> {
  const source = await getDatabase(sourceId);
  if (!source) return null;
  const db = getAsyncDbAdapter();
  const id = newId();
  const now = nowIso();
  await db.run(
    "INSERT INTO databases (id, page_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    [id, pageId, source.title, now, now],
  );
  const propertyMap = new Map<string, string>();
  for (const property of source.properties) {
    const nextId = newId();
    propertyMap.set(property.id, nextId);
    await db.run(
      `INSERT INTO database_properties (id, database_id, name, type, options, position)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        nextId,
        id,
        property.name,
        property.type,
        JSON.stringify(property.options),
        property.position,
      ],
    );
  }
  for (const row of source.rows) {
    const values: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row.values)) {
      values[propertyMap.get(key) ?? key] = value;
    }
    await db.run(
      `INSERT INTO database_rows (id, database_id, data, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        id,
        JSON.stringify(values),
        row.position,
        row.createdAt,
        now,
      ],
    );
  }
  for (const view of source.views) {
    await db.run(
      `INSERT INTO database_views (id, database_id, name, type, config, position)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        id,
        view.name,
        view.type,
        JSON.stringify(view.config),
        view.position,
      ],
    );
  }
  return id;
}
async function normalizeRowValues(
  databaseId: string,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const db = getAsyncDbAdapter();
  const rows = await db.all<Record<string, unknown>>(
    "SELECT * FROM database_properties WHERE database_id = ?",
    [databaseId],
  );
  const properties = rows.map(asProperty);
  const clean: Record<string, unknown> = {};
  for (const property of properties) {
    const value = values[property.id];
    if (value === undefined) continue;
    if (value === null || value === "") {
      clean[property.id] = property.type === "checkbox" ? false : null;
      continue;
    }
    if (property.type === "number") {
      const number = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(number)) {
        throw new Error(`「${property.name}」需要数字`);
      }
      clean[property.id] = number;
      continue;
    }
    if (property.type === "checkbox") {
      if (typeof value !== "boolean") {
        throw new Error(`「${property.name}」需要布尔值`);
      }
      clean[property.id] = value;
      continue;
    }
    if (property.type === "multi_select") {
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
        throw new Error(`「${property.name}」需要多选数组`);
      }
      const choices = choicesFrom(property.options);
      if (choices.length > 0 && value.some((item) => !choices.includes(item))) {
        throw new Error(`「${property.name}」包含无效选项`);
      }
      clean[property.id] = value;
      continue;
    }
    if (typeof value !== "string") {
      throw new Error(`「${property.name}」需要文本`);
    }
    if (property.type === "select") {
      const choices = choicesFrom(property.options);
      if (choices.length > 0 && !choices.includes(value)) {
        throw new Error(`「${property.name}」选项不存在`);
      }
      clean[property.id] = value;
      continue;
    }
    if (property.type === "date" && !/^\d{4}-\d{2}-\d{2}/.test(value)) {
      throw new Error(`「${property.name}」需要日期`);
    }
    clean[property.id] = value;
  }
  return clean;
}

function choicesFrom(options: Record<string, unknown>): string[] {
  const raw = options.choices;
  return Array.isArray(raw)
    ? raw
        .map((item) =>
          typeof item === "string"
            ? item
            : String((item as { label?: unknown })?.label ?? ""),
        )
        .filter(Boolean)
    : [];
}
export async function deleteView(
  databaseId: string,
  viewId: string,
): Promise<boolean> {
  const db = getAsyncDbAdapter();
  const view = await db.get<{ id?: string }>(
    "SELECT id FROM database_views WHERE database_id = ? AND id = ?",
    [databaseId, viewId],
  );
  if (!view) return false;
  const count = await db.get<{ count?: number }>(
    "SELECT COUNT(*) AS count FROM database_views WHERE database_id = ?",
    [databaseId],
  );
  if (Number(count?.count ?? 0) <= 1) return false;
  await db.run(
    "DELETE FROM database_views WHERE database_id = ? AND id = ?",
    [databaseId, viewId],
  );
  return true;
}