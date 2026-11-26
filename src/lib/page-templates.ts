import { getDb, newId, nowIso } from "@/lib/db";

export type CustomTemplate = {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  title: string;
  doc: string;
  createdAt: string;
};

export function listCustomTemplates(): CustomTemplate[] {
  const rows = getDb()
    .prepare(
      "SELECT id, name, description, icon, title, doc, created_at FROM page_templates ORDER BY created_at DESC",
    )
    .all() as Array<{
    id: string;
    name: string;
    description: string;
    icon: string | null;
    title: string;
    doc: string;
    created_at: string;
  }>;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    title: row.title,
    doc: row.doc,
    createdAt: row.created_at,
  }));
}

export function createCustomTemplate(input: {
  name: string;
  description?: string;
  icon?: string | null;
  title?: string;
  doc: string;
}): CustomTemplate {
  const name = input.name.trim().slice(0, 40);
  if (!name) throw new Error("模板名称不能为空");
  if (input.doc.length > 2_000_000) throw new Error("模板内容过大");
  const id = newId();
  const createdAt = nowIso();
  getDb()
    .prepare(
      `INSERT INTO page_templates (id, name, description, icon, title, doc, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      name,
      (input.description ?? "").trim().slice(0, 120),
      input.icon ?? null,
      (input.title ?? "").slice(0, 200),
      input.doc,
      createdAt,
    );
  return {
    id,
    name,
    description: (input.description ?? "").trim().slice(0, 120),
    icon: input.icon ?? null,
    title: (input.title ?? "").slice(0, 200),
    doc: input.doc,
    createdAt,
  };
}

export function deleteCustomTemplate(id: string): void {
  getDb().prepare("DELETE FROM page_templates WHERE id = ?").run(id);
}
